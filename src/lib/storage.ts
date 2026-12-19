import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_BOARDS, SEED_RECIPES } from './seedRecipes';
import {
  BoardSchema,
  CustomStoreSchema,
  RecipeSchema,
  type Board,
  type CustomStore,
  type Recipe,
  type SupermarketKey,
} from './types';

export interface PlannerUserState {
  selectedIds: string[];
  servingsOverride: Record<string, number>;
  madeItIds: string[];
  checkedKeys: string[];
  currentStore: SupermarketKey;
  customStores: CustomStore[];
  hidePantry: boolean;
  updatedAt: string;
}

export const DEFAULT_USER_STATE: PlannerUserState = {
  selectedIds: ['sliders', 'crispy_salmon_bites', 'fondant_leeks'],
  servingsOverride: {},
  madeItIds: [],
  checkedKeys: [],
  currentStore: 'tesco',
  customStores: [],
  hidePantry: false,
  updatedAt: '2026-11-23T00:00:00.000Z',
};

interface LocalDbShape {
  boards: Board[];
  recipes: Recipe[];
  state?: PlannerUserState;
}

const DATA_DIR = path.join(process.cwd(), 'data');
const LOCAL_DB_PATH = path.join(DATA_DIR, 'db.json');

let memoryFallback: LocalDbShape | null = null;
let pgPoolPromise: Promise<import('pg').Pool | null> | null = null;
let pgMigrated = false;

export function getDatabaseUrl(): string | undefined {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL_NON_POOLING ||
    undefined
  );
}

async function getPgPool(): Promise<import('pg').Pool | null> {
  const connectionString = getDatabaseUrl();
  if (!connectionString) return null;

  if (!pgPoolPromise) {
    pgPoolPromise = (async () => {
      try {
        const { Pool } = await import('pg');
        const pool = new Pool({
          connectionString,
          max: 5,
          ssl: connectionString.includes('localhost') ? undefined : { rejectUnauthorized: false },
        });
        return pool;
      } catch (err) {
        console.error('[storage] Postgres init failed, falling back to local storage:', err);
        return null;
      }
    })();
  }
  const pool = await pgPoolPromise;
  if (pool && !pgMigrated) {
    await ensurePgSchema(pool);
    pgMigrated = true;
  }
  return pool;
}

async function ensurePgSchema(pool: import('pg').Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS p2p_boards (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS p2p_recipes (
      id TEXT PRIMARY KEY,
      board_id TEXT NOT NULL,
      status TEXT NOT NULL,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_p2p_recipes_board ON p2p_recipes(board_id);
    CREATE TABLE IF NOT EXISTS p2p_state (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const existing = await pool.query('SELECT COUNT(*)::int AS count FROM p2p_recipes');
  if ((existing.rows[0]?.count ?? 0) === 0) {
    for (const board of DEFAULT_BOARDS) {
      await pool.query(
        'INSERT INTO p2p_boards (id, data) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING',
        [board.id, JSON.stringify(board)],
      );
    }
    for (const recipe of SEED_RECIPES) {
      await pool.query(
        'INSERT INTO p2p_recipes (id, board_id, status, data) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING',
        [recipe.id, recipe.boardId, recipe.status, JSON.stringify(recipe)],
      );
    }
  } else {
    // Refresh built-in curated starter recipes when photos or ingredients are updated
    for (const board of DEFAULT_BOARDS) {
      await pool.query(
        `UPDATE p2p_boards SET data = $2, updated_at = NOW()
         WHERE id = $1 AND (data->>'source') = 'curated' AND (data->>'lastSyncedAt') IS DISTINCT FROM $3`,
        [board.id, JSON.stringify(board), board.lastSyncedAt],
      );
    }
    for (const recipe of SEED_RECIPES) {
      await pool.query(
        `UPDATE p2p_recipes SET data = $2, updated_at = NOW()
         WHERE id = $1 AND (data->>'sourceType') = 'curated' AND (data->>'extractedAt') IS DISTINCT FROM $3`,
        [recipe.id, JSON.stringify(recipe), recipe.extractedAt],
      );
    }
  }
}

function readLocalDb(): LocalDbShape {
  if (memoryFallback) return memoryFallback;

  try {
    if (fs.existsSync(LOCAL_DB_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_DB_PATH, 'utf-8')) as Partial<LocalDbShape>;
      const seedBoardMap = new Map(DEFAULT_BOARDS.map((b) => [b.id, b]));
      const seedRecipeMap = new Map(SEED_RECIPES.map((r) => [r.id, r]));
      let dirty = false;

      const boards = (parsed.boards || DEFAULT_BOARDS).map((b) => {
        const valid = BoardSchema.parse(b);
        const seed = seedBoardMap.get(valid.id);
        if (seed && valid.source === 'curated' && valid.lastSyncedAt !== seed.lastSyncedAt) {
          dirty = true;
          return { ...seed };
        }
        return valid;
      });
      const recipes = (parsed.recipes || SEED_RECIPES).map((r) => {
        const valid = RecipeSchema.parse(r);
        const seed = seedRecipeMap.get(valid.id);
        if (seed && valid.sourceType === 'curated' && valid.extractedAt !== seed.extractedAt) {
          dirty = true;
          return { ...seed };
        }
        return valid;
      });
      const state = parsed.state ? { ...DEFAULT_USER_STATE, ...parsed.state } : { ...DEFAULT_USER_STATE };
      memoryFallback = { boards, recipes, state };
      if (dirty) writeLocalDb(memoryFallback);
      return memoryFallback;
    }
  } catch (err) {
    console.warn('[storage] Failed reading local db.json, seeding defaults:', err);
  }

  memoryFallback = {
    boards: DEFAULT_BOARDS.map((b) => ({ ...b })),
    recipes: SEED_RECIPES.map((r) => ({ ...r })),
    state: { ...DEFAULT_USER_STATE },
  };
  writeLocalDb(memoryFallback);
  return memoryFallback;
}

function writeLocalDb(db: LocalDbShape): void {
  memoryFallback = db;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
  } catch {
    // Read-only filesystem (e.g. Vercel without Postgres): keep in memory gracefully
  }
}

export async function getAllBoards(): Promise<Board[]> {
  const pool = await getPgPool();
  if (pool) {
    const res = await pool.query('SELECT data FROM p2p_boards ORDER BY updated_at DESC');
    return res.rows.map((row) => BoardSchema.parse(row.data));
  }
  return readLocalDb().boards;
}

export async function upsertBoard(board: Board): Promise<Board> {
  const valid = BoardSchema.parse(board);
  const pool = await getPgPool();
  if (pool) {
    await pool.query(
      `INSERT INTO p2p_boards (id, data, updated_at) VALUES ($1, $2, NOW())
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      [valid.id, JSON.stringify(valid)],
    );
    return valid;
  }

  const db = readLocalDb();
  const idx = db.boards.findIndex((b) => b.id === valid.id);
  if (idx >= 0) db.boards[idx] = valid;
  else db.boards.unshift(valid);
  writeLocalDb(db);
  return valid;
}

export async function getAllRecipes(boardId?: string): Promise<Recipe[]> {
  const pool = await getPgPool();
  if (pool) {
    const res =
      boardId && boardId !== 'all'
        ? await pool.query('SELECT data FROM p2p_recipes WHERE board_id = $1 ORDER BY updated_at DESC', [boardId])
        : await pool.query('SELECT data FROM p2p_recipes ORDER BY updated_at DESC');
    return res.rows.map((row) => RecipeSchema.parse(row.data));
  }

  const all = readLocalDb().recipes;
  if (boardId && boardId !== 'all') {
    return all.filter((r) => r.boardId === boardId);
  }
  return all;
}

export async function getRecipeById(id: string): Promise<Recipe | null> {
  const pool = await getPgPool();
  if (pool) {
    const res = await pool.query('SELECT data FROM p2p_recipes WHERE id = $1 LIMIT 1', [id]);
    return res.rows[0] ? RecipeSchema.parse(res.rows[0].data) : null;
  }
  return readLocalDb().recipes.find((r) => r.id === id) ?? null;
}

export async function upsertRecipe(recipe: Recipe): Promise<Recipe> {
  const valid = RecipeSchema.parse(recipe);
  const pool = await getPgPool();
  if (pool) {
    await pool.query(
      `INSERT INTO p2p_recipes (id, board_id, status, data, updated_at) VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (id) DO UPDATE SET board_id = EXCLUDED.board_id, status = EXCLUDED.status, data = EXCLUDED.data, updated_at = NOW()`,
      [valid.id, valid.boardId, valid.status, JSON.stringify(valid)],
    );
    return valid;
  }

  const db = readLocalDb();
  const idx = db.recipes.findIndex((r) => r.id === valid.id);
  if (idx >= 0) db.recipes[idx] = valid;
  else db.recipes.unshift(valid);
  writeLocalDb(db);
  return valid;
}

export async function deleteRecipe(id: string): Promise<boolean> {
  const pool = await getPgPool();
  if (pool) {
    const res = await pool.query('DELETE FROM p2p_recipes WHERE id = $1', [id]);
    return (res.rowCount ?? 0) > 0;
  }

  const db = readLocalDb();
  const before = db.recipes.length;
  db.recipes = db.recipes.filter((r) => r.id !== id);
  if (db.recipes.length !== before) {
    writeLocalDb(db);
    return true;
  }
  return false;
}

export async function getUserState(): Promise<PlannerUserState> {
  const pool = await getPgPool();
  const raw: Partial<PlannerUserState> = pool
    ? ((await pool.query("SELECT data FROM p2p_state WHERE id = 'default' LIMIT 1")).rows[0]?.data || {})
    : readLocalDb().state || {};
  const merged = { ...DEFAULT_USER_STATE, ...raw };
  const validCustomStores: CustomStore[] = [];
  if (Array.isArray(merged.customStores)) {
    for (const s of merged.customStores) {
      const parsed = CustomStoreSchema.safeParse(s);
      if (parsed.success) validCustomStores.push(parsed.data);
    }
  }
  return { ...merged, customStores: validCustomStores };
}

export async function saveUserState(partial: Partial<PlannerUserState>): Promise<PlannerUserState> {
  const current = await getUserState();
  const merged: PlannerUserState = {
    ...current,
    ...partial,
    updatedAt: new Date().toISOString(),
  };

  const pool = await getPgPool();
  if (pool) {
    await pool.query(
      `INSERT INTO p2p_state (id, data, updated_at) VALUES ('default', $1, NOW())
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      [JSON.stringify(merged)],
    );
    return merged;
  }

  const db = readLocalDb();
  db.state = merged;
  writeLocalDb(db);
  return merged;
}

export function getStorageMode(): 'local-only' {
  return 'local-only';
}

export function getCuratedBoards(): Board[] {
  return DEFAULT_BOARDS.map((b) => ({ ...b }));
}

export function getCuratedRecipes(): Recipe[] {
  return SEED_RECIPES.map((r) => ({ ...r }));
}

export function derivePrivateClaimToken(secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update('p2p-private-local-claim-v1')
    .digest('hex')
    .slice(0, 24);
}

export function getValidPrivateClaimTokens(): string[] {
  const tokens = new Set<string>();
  const explicit = (process.env.LOCAL_MIGRATION_TOKEN || '').trim();
  if (explicit.length >= 12) {
    tokens.add(explicit);
  }
  const secretCandidates = [
    process.env.SESSION_SECRET,
    process.env.GEMINI_API_KEY,
    getDatabaseUrl(),
  ].filter((v): v is string => Boolean(v && v.trim().length >= 8));

  for (const secret of secretCandidates) {
    tokens.add(derivePrivateClaimToken(secret.trim()));
  }
  return Array.from(tokens);
}

export function isValidPrivateClaimToken(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return false;
  const validTokens = getValidPrivateClaimTokens();
  const candBuf = Buffer.from(trimmed, 'utf8');
  for (const valid of validTokens) {
    const validBuf = Buffer.from(valid, 'utf8');
    if (candBuf.length === validBuf.length && crypto.timingSafeEqual(candBuf, validBuf)) {
      return true;
    }
  }
  return false;
}

export interface CloudMigrationExport {
  boards: Board[];
  recipes: Recipe[];
  state: PlannerUserState | null;
  source: 'postgres' | 'local-json' | 'empty';
}

/**
 * Private one-time read of legacy shared DB records so the owner can move existing
 * imported Pinterest recipes onto their own device before wiping the cloud copy.
 */
export async function exportLegacyCloudData(): Promise<CloudMigrationExport> {
  const pool = await getPgPool();
  if (pool) {
    const [boardsRes, recipesRes, stateRes] = await Promise.all([
      pool.query('SELECT data FROM p2p_boards ORDER BY updated_at DESC'),
      pool.query('SELECT data FROM p2p_recipes ORDER BY updated_at DESC'),
      pool.query("SELECT data FROM p2p_state WHERE id = 'default' LIMIT 1"),
    ]);

    const boards: Board[] = [];
    for (const row of boardsRes.rows) {
      const parsed = BoardSchema.safeParse(row.data);
      if (parsed.success && parsed.data.source !== 'curated') {
        boards.push(parsed.data);
      }
    }

    const recipes: Recipe[] = [];
    for (const row of recipesRes.rows) {
      const parsed = RecipeSchema.safeParse(row.data);
      if (parsed.success && parsed.data.sourceType !== 'curated') {
        recipes.push(parsed.data);
      }
    }

    let state: PlannerUserState | null = null;
    if (stateRes.rows[0]?.data) {
      const raw = stateRes.rows[0].data as Partial<PlannerUserState>;
      const validCustomStores: CustomStore[] = [];
      if (Array.isArray(raw.customStores)) {
        for (const s of raw.customStores) {
          const parsed = CustomStoreSchema.safeParse(s);
          if (parsed.success) validCustomStores.push(parsed.data);
        }
      }
      state = { ...DEFAULT_USER_STATE, ...raw, customStores: validCustomStores };
    }

    return {
      boards,
      recipes,
      state,
      source: boards.length > 0 || recipes.length > 0 || state ? 'postgres' : 'empty',
    };
  }

  const localDb = readLocalDb();
  const boards = localDb.boards.filter((b) => b.source !== 'curated');
  const recipes = localDb.recipes.filter((r) => r.sourceType !== 'curated');
  const state = localDb.state || null;
  return {
    boards,
    recipes,
    state,
    source: boards.length > 0 || recipes.length > 0 || state ? 'local-json' : 'empty',
  };
}

/**
 * Permanently erases all non-curated boards, non-curated recipes, and shared user state
 * from the legacy cloud/local database so zero personal data remains on the server.
 */
export async function wipeLegacyCloudData(): Promise<{ deletedBoards: number; deletedRecipes: number; clearedState: boolean }> {
  const pool = await getPgPool();
  if (pool) {
    const [bRes, rRes, sRes] = await Promise.all([
      pool.query("DELETE FROM p2p_boards WHERE (data->>'source') IS DISTINCT FROM 'curated'"),
      pool.query("DELETE FROM p2p_recipes WHERE (data->>'sourceType') IS DISTINCT FROM 'curated'"),
      pool.query("DELETE FROM p2p_state WHERE id = 'default'"),
    ]);
    return {
      deletedBoards: bRes.rowCount ?? 0,
      deletedRecipes: rRes.rowCount ?? 0,
      clearedState: (sRes.rowCount ?? 0) > 0,
    };
  }

  const localDb = readLocalDb();
  const deletedBoards = localDb.boards.filter((b) => b.source !== 'curated').length;
  const deletedRecipes = localDb.recipes.filter((r) => r.sourceType !== 'curated').length;
  const hadState = Boolean(localDb.state);
  writeLocalDb({
    boards: getCuratedBoards(),
    recipes: getCuratedRecipes(),
  });
  return { deletedBoards, deletedRecipes, clearedState: hadState };
}
