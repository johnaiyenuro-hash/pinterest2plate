'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  Clock,
  Dices,
  Film,
  FilterX,
  Loader2,
  Lock,
  Plus,
  Search,
  ShoppingBasket,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { BasketPanel } from './BasketPanel';
import { DevicePrivacyModal, type LocalBackupPayload } from './DevicePrivacyModal';
import { ImportModal, type ExtractionProgressItem } from './ImportModal';
import { KitchenTimerBar, type ActiveTimer } from './KitchenTimerBar';
import { ExtractingPinCard, RecipeCard } from './RecipeCard';
import { RecipePlanModal } from './RecipePlanModal';
import { consolidateBasket } from '@/lib/consolidate';
import { FOOD_TABS } from '@/lib/foodTags';
import type { PlannerUserState } from '@/lib/storage';
import { resolveStore } from '@/lib/stores';
import { unlockTimerAudio } from '@/lib/timerAudio';
import {
  RECIPE_CATEGORIES,
  type Board,
  type CustomStore,
  type RawPin,
  type Recipe,
  type SupermarketKey,
} from '@/lib/types';

interface RuntimeStatus {
  geminiConfigured: boolean;
  pinterestOAuthConfigured: boolean;
  pinterestConnected: boolean;
  storageMode: 'local-only' | 'postgres' | 'local-json';
}

interface MealPlannerAppProps {
  initialBoards: Board[];
  initialRecipes: Recipe[];
  initialUserState: PlannerUserState;
  initialStorageMode: 'local-only' | 'postgres' | 'local-json';
}

const LS_SELECTED = 'p2p_v2_selected';
const LS_SERVINGS = 'p2p_v2_servings';
const LS_PANTRY_CHECKED = 'p2p_v2_pantry_checked';
const LS_HIDE_PANTRY = 'p2p_v2_hide_pantry';
const LS_STORE = 'p2p_v2_store';
const LS_CUSTOM_STORES = 'p2p_v2_custom_stores';
const LS_LOCAL_RECIPES = 'p2p_v2_imported_recipes';
const LS_EDITED_CURATED = 'p2p_v2_edited_curated';
const LS_LOCAL_BOARDS = 'p2p_v2_imported_boards';
const LS_MADE_IT = 'p2p_v2_made_it';

export function MealPlannerApp({
  initialBoards,
  initialRecipes,
  initialUserState,
  initialStorageMode,
}: MealPlannerAppProps) {
  const [boards, setBoards] = useState<Board[]>(initialBoards);
  const [recipes, setRecipes] = useState<Recipe[]>(initialRecipes);
  const [activeBoardId, setActiveBoardId] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>(initialUserState.selectedIds);
  const [servingsOverride, setServingsOverride] = useState<Record<string, number>>(
    initialUserState.servingsOverride || {},
  );
  const [currentStore, setCurrentStore] = useState<SupermarketKey>(initialUserState.currentStore || 'tesco');
  const [customStores, setCustomStores] = useState<CustomStore[]>(initialUserState.customStores || []);
  const [hidePantry, setHidePantry] = useState(Boolean(initialUserState.hidePantry));
  const [checkedKeys, setCheckedKeys] = useState<Set<string>>(
    () => new Set(initialUserState.checkedKeys || []),
  );
  const [madeItIds, setMadeItIds] = useState<Set<string>>(
    () => new Set(initialUserState.madeItIds || []),
  );
  const stateHydratedRef = useRef(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [activeFoodTab, setActiveFoodTab] = useState<string>('all');
  const [mediaFilter, setMediaFilter] = useState<'all' | 'video' | 'quick'>('all');
  const [cookedFilter, setCookedFilter] = useState<'all' | 'to_try' | 'made'>('all');

  // Modals & drawers
  const [activeRecipeId, setActiveRecipeId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importInitialUrl, setImportInitialUrl] = useState<string | undefined>(undefined);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [claimTokenFromUrl, setClaimTokenFromUrl] = useState<string | undefined>(undefined);
  const [skippedDrawerOpen, setSkippedDrawerOpen] = useState(false);
  const [mobileBasketOpen, setMobileBasketOpen] = useState(false);
  const [boardMenuOpen, setBoardMenuOpen] = useState(false);

  // Extraction state + AbortController for Cancel Import
  const [progressItems, setProgressItems] = useState<ExtractionProgressItem[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [extensionReady, setExtensionReady] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [runtimeStatus, setRuntimeStatus] = useState<RuntimeStatus>({
    geminiConfigured: true,
    pinterestOAuthConfigured: false,
    pinterestConnected: false,
    storageMode: initialStorageMode,
  });

  // Active timers & toast
  const [timers, setTimers] = useState<ActiveTimer[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  // Hydrate ALL private state strictly from this device's localStorage (zero shared cloud sync!)
  useEffect(() => {
    try {
      const savedSelected = JSON.parse(localStorage.getItem(LS_SELECTED) || 'null');
      if (Array.isArray(savedSelected)) setSelectedIds(savedSelected);

      const savedServings = JSON.parse(localStorage.getItem(LS_SERVINGS) || 'null');
      if (savedServings && typeof savedServings === 'object') setServingsOverride(savedServings);

      const savedChecked = JSON.parse(localStorage.getItem(LS_PANTRY_CHECKED) || 'null');
      if (Array.isArray(savedChecked)) setCheckedKeys(new Set(savedChecked));

      const savedHidePantry = localStorage.getItem(LS_HIDE_PANTRY);
      if (savedHidePantry === 'true' || savedHidePantry === 'false') {
        setHidePantry(savedHidePantry === 'true');
      }

      const savedMadeIt = JSON.parse(localStorage.getItem(LS_MADE_IT) || 'null');
      if (Array.isArray(savedMadeIt)) setMadeItIds(new Set(savedMadeIt));

      const savedStore = localStorage.getItem(LS_STORE) as SupermarketKey | null;
      if (savedStore) setCurrentStore(savedStore);

      const savedCustomStores = JSON.parse(localStorage.getItem(LS_CUSTOM_STORES) || 'null');
      if (Array.isArray(savedCustomStores)) setCustomStores(savedCustomStores);

      const cachedLocalRecipes = JSON.parse(localStorage.getItem(LS_LOCAL_RECIPES) || '[]') as Recipe[];
      const cachedEditedCurated = JSON.parse(localStorage.getItem(LS_EDITED_CURATED) || '[]') as Recipe[];
      const cachedLocalBoards = JSON.parse(localStorage.getItem(LS_LOCAL_BOARDS) || '[]') as Board[];

      if (
        (Array.isArray(cachedLocalRecipes) && cachedLocalRecipes.length > 0) ||
        (Array.isArray(cachedEditedCurated) && cachedEditedCurated.length > 0)
      ) {
        setRecipes((prev) => {
          const map = new Map<string, Recipe>();
          // Put user's private imported recipes first so they appear at the top of the catalog
          if (Array.isArray(cachedLocalRecipes)) {
            for (const r of cachedLocalRecipes) {
              if (r && r.id) map.set(r.id, r);
            }
          }
          for (const r of prev) {
            if (!map.has(r.id)) map.set(r.id, r);
          }
          // Apply any local edits made to starter recipes
          if (Array.isArray(cachedEditedCurated)) {
            for (const r of cachedEditedCurated) {
              if (r && r.id) map.set(r.id, r);
            }
          }
          return Array.from(map.values());
        });
      }

      if (Array.isArray(cachedLocalBoards) && cachedLocalBoards.length > 0) {
        setBoards((prev) => {
          const map = new Map<string, Board>();
          for (const b of cachedLocalBoards) {
            if (b && b.id) map.set(b.id, b);
          }
          for (const b of prev) {
            if (!map.has(b.id)) map.set(b.id, b);
          }
          return Array.from(map.values());
        });
      }
    } catch {
      // ignore storage errors
    } finally {
      stateHydratedRef.current = true;
    }

    fetch('/api/status')
      .then((r) => r.json())
      .then((d: RuntimeStatus) => setRuntimeStatus(d))
      .catch(() => {});

    // Handle private one-time claim link (?claim=...), Bookmarklet (?import=...), and Pinterest OAuth
    const params = new URLSearchParams(window.location.search);
    const claimParam = params.get('claim');
    const importBatchParam = params.get('importBatch');
    const importUrlParam = params.get('import');
    if (claimParam) {
      setClaimTokenFromUrl(claimParam);
      setPrivacyOpen(true);
      window.history.replaceState({}, '', '/');
    } else if (importBatchParam) {
      setImportInitialUrl(importBatchParam);
      setImportOpen(true);
      notify('Loaded scrolled pins from your Pinterest board — click Add New Pins!');
      window.history.replaceState({}, '', '/');
    } else if (importUrlParam) {
      setImportInitialUrl(importUrlParam);
      setImportOpen(true);
      window.history.replaceState({}, '', '/');
    } else if (params.has('extImport')) {
      window.history.replaceState({}, '', '/');
    }
    const pinterestParam = params.get('pinterest');
    if (pinterestParam === 'connected') {
      setImportOpen(true);
      notify('Connected to your Pinterest account!');
      window.history.replaceState({}, '', '/');
    } else if (pinterestParam === 'error') {
      notify(`Pinterest auth notice: ${params.get('reason') || 'cancelled'}`);
      window.history.replaceState({}, '', '/');
    }
  }, [notify]);

  const persistLocalRecipes = useCallback((nextRecipes: Recipe[], editedCuratedId?: string) => {
    try {
      const importedOnly = nextRecipes.filter((r) => r.sourceType !== 'curated');
      localStorage.setItem(LS_LOCAL_RECIPES, JSON.stringify(importedOnly));
      if (editedCuratedId) {
        const prevEdited = JSON.parse(localStorage.getItem(LS_EDITED_CURATED) || '[]') as Recipe[];
        const target = nextRecipes.find((r) => r.id === editedCuratedId);
        if (target && target.sourceType === 'curated') {
          const nextEdited = [target, ...prevEdited.filter((r) => r.id !== target.id)];
          localStorage.setItem(LS_EDITED_CURATED, JSON.stringify(nextEdited));
        }
      }
    } catch {
      // If storage is nearly full, retry without rawCaption fields
      try {
        const slim = nextRecipes
          .filter((r) => r.sourceType !== 'curated')
          .map((r) => ({ ...r, rawCaption: undefined }));
        localStorage.setItem(LS_LOCAL_RECIPES, JSON.stringify(slim));
      } catch {
        // ignore quota errors
      }
    }
  }, []);

  const persistLocalBoards = useCallback((nextBoards: Board[]) => {
    try {
      const customBoards = nextBoards.filter((b) => b.source !== 'curated');
      localStorage.setItem(LS_LOCAL_BOARDS, JSON.stringify(customBoards));
    } catch {
      // ignore quota errors
    }
  }, []);

  const mergeRecipeIntoState = useCallback(
    (incoming: Recipe, isCuratedEdit = false) => {
      setRecipes((prev) => {
        const idx = prev.findIndex((r) => r.id === incoming.id);
        const next = idx >= 0 ? prev.map((r, i) => (i === idx ? incoming : r)) : [incoming, ...prev];
        persistLocalRecipes(next, isCuratedEdit ? incoming.id : undefined);
        return next;
      });
    },
    [persistLocalRecipes],
  );

  const toggleSelectRecipe = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
      localStorage.setItem(LS_SELECTED, JSON.stringify(next));
      return next;
    });
  }, []);

  const toggleMadeIt = useCallback(
    (id: string) => {
      setMadeItIds((prev) => {
        const next = new Set(prev);
        const wasMade = next.has(id);
        if (wasMade) next.delete(id);
        else next.add(id);
        localStorage.setItem(LS_MADE_IT, JSON.stringify(Array.from(next)));
        notify(wasMade ? 'Moved back to To Try' : 'Marked as Made It!');
        return next;
      });
    },
    [notify],
  );

  const markMadeIt = useCallback(
    (id: string) => {
      setMadeItIds((prev) => {
        if (prev.has(id)) return prev;
        const next = new Set(prev);
        next.add(id);
        localStorage.setItem(LS_MADE_IT, JSON.stringify(Array.from(next)));
        notify('Nice cooking! Marked as Made It');
        return next;
      });
    },
    [notify],
  );

  const handleToggleItemChecked = useCallback((key: string) => {
    setCheckedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      localStorage.setItem(LS_PANTRY_CHECKED, JSON.stringify(Array.from(next)));
      return next;
    });
  }, []);

  const handleSelectStore = useCallback((store: SupermarketKey) => {
    setCurrentStore(store);
    localStorage.setItem(LS_STORE, store);
  }, []);

  const handleAddCustomStore = useCallback(
    (store: CustomStore) => {
      setCustomStores((prev) => {
        const next = [...prev.filter((s) => s.id !== store.id), store];
        localStorage.setItem(LS_CUSTOM_STORES, JSON.stringify(next));
        return next;
      });
      setCurrentStore(store.id);
      localStorage.setItem(LS_STORE, store.id);
      notify(`Added ${store.name} to your shops`);
    },
    [notify],
  );

  const handleDeleteCustomStore = useCallback(
    (id: string) => {
      let removedName = '';
      setCustomStores((prev) => {
        const target = prev.find((s) => s.id === id);
        if (target) removedName = target.name;
        const next = prev.filter((s) => s.id !== id);
        localStorage.setItem(LS_CUSTOM_STORES, JSON.stringify(next));
        return next;
      });
      setCurrentStore((prev) => {
        if (prev === id) {
          localStorage.setItem(LS_STORE, 'tesco');
          return 'tesco';
        }
        return prev;
      });
      if (removedName) notify(`Removed ${removedName}`);
    },
    [notify],
  );

  const handleStartTimer = useCallback(
    (label: string, recipeTitle: string, minutes: number) => {
      unlockTimerAudio();
      const totalSeconds = Math.max(10, Math.round(minutes * 60));
      setTimers((prev) => [
        ...prev,
        {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          label,
          recipeTitle,
          totalSeconds,
          remainingSeconds: totalSeconds,
          endsAt: Date.now() + totalSeconds * 1000,
          running: true,
          finished: false,
          alarmSilenced: false,
        },
      ]);
      notify(`Started ${minutes}m timer: ${label}`);
    },
    [notify],
  );

  const handleCancelImport = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setExtracting(false);
    setProgressItems((prev) =>
      prev.map((item) =>
        item.state === 'queued' || item.state === 'extracting'
          ? { ...item, state: 'cancelled' }
          : item,
      ),
    );
    notify('Import cancelled — already-extracted recipes were kept.');
  }, [notify]);

  // Batch extraction runner with AbortController cancel support
  const runBatchExtraction = useCallback(
    async (
      board: Board,
      cachedRecipes: Recipe[],
      pendingPins: RawPin[],
      skipEnrich = false,
      controller?: AbortController,
    ) => {
      setBoards((prev) => {
        const idx = prev.findIndex((b) => b.id === board.id);
        const next = idx >= 0 ? prev.map((b, i) => (i === idx ? board : b)) : [board, ...prev];
        persistLocalBoards(next);
        return next;
      });

      if (cachedRecipes.length > 0) {
        for (const r of cachedRecipes) mergeRecipeIntoState(r);
      }

      if (pendingPins.length === 0) {
        setActiveBoardId(board.id);
        setExtracting(false);
        notify(`No unimported pins left in this batch (${cachedRecipes.length} already in library)`);
        return;
      }

      setActiveBoardId(board.id);
      setExtracting(true);
      setProgressItems(pendingPins.map((pin) => ({ pin, state: 'queued' })));

      const activeController = controller || new AbortController();
      abortControllerRef.current = activeController;

      const queue = [...pendingPins];
      let readyCount = 0;
      let skippedCount = 0;
      let missingKeyHit = false;

      const worker = async () => {
        while (queue.length > 0 && !missingKeyHit && !activeController.signal.aborted) {
          const pin = queue.shift();
          if (!pin) break;

          setProgressItems((prev) =>
            prev.map((item) =>
              item.pin.pinId === pin.pinId ? { ...item, state: 'extracting' } : item,
            ),
          );

          try {
            const res = await fetch('/api/pins/extract', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ pin, skipEnrich }),
              signal: activeController.signal,
            });
            const data = await res.json();

            if (!res.ok) {
              if (data.code === 'MISSING_GEMINI_KEY') {
                missingKeyHit = true;
                setRuntimeStatus((s) => ({ ...s, geminiConfigured: false }));
              }
              throw new Error(data.error || `HTTP ${res.status}`);
            }

            const recipe = data.recipe as Recipe;
            mergeRecipeIntoState(recipe);

            if (recipe.status === 'skipped_non_recipe') {
              skippedCount++;
              setProgressItems((prev) =>
                prev.map((item) =>
                  item.pin.pinId === pin.pinId
                    ? { ...item, state: 'skipped', recipeTitle: recipe.title, sourceType: recipe.sourceType }
                    : item,
                ),
              );
            } else {
              readyCount++;
              setProgressItems((prev) =>
                prev.map((item) =>
                  item.pin.pinId === pin.pinId
                    ? { ...item, state: 'ready', recipeTitle: recipe.title, sourceType: recipe.sourceType }
                    : item,
                ),
              );
            }
          } catch (err) {
            if (activeController.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
              setProgressItems((prev) =>
                prev.map((item) =>
                  item.pin.pinId === pin.pinId ? { ...item, state: 'cancelled' } : item,
                ),
              );
              break;
            }
            const msg = err instanceof Error ? err.message : 'Extraction failed';
            setProgressItems((prev) =>
              prev.map((item) =>
                item.pin.pinId === pin.pinId ? { ...item, state: 'error', error: msg } : item,
              ),
            );
          }
        }
      };

      await Promise.all([worker(), worker()]);

      if (!activeController.signal.aborted) {
        abortControllerRef.current = null;
        setExtracting(false);
        if (missingKeyHit) {
          notify('Add GEMINI_API_KEY to extract video & image pins.');
        } else {
          notify(
            `Added ${readyCount} new recipe${readyCount === 1 ? '' : 's'}${
              skippedCount > 0 ? ` (${skippedCount} non-recipe skipped)` : ''
            }`,
          );
        }
      }
    },
    [mergeRecipeIntoState, notify, persistLocalBoards],
  );

  const handleStartSingleLinkImport = useCallback(
    async (url: string) => {
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setExtracting(true);
      setProgressItems([]);

      try {
        const excludeIds = recipes.map((r) => r.id);
        const res = await fetch('/api/boards/discover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, maxPins: 6, samplingMode: 'latest', excludeIds }),
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not read that link');

        await runBatchExtraction(
          data.board,
          data.cachedRecipes || [],
          data.pendingPins || [],
          false,
          controller,
        );
      } catch (err) {
        if (controller.signal.aborted) return;
        setExtracting(false);
        notify(err instanceof Error ? err.message : 'Could not add that recipe');
      }
    },
    [notify, recipes, runBatchExtraction],
  );

  // Listen for Chrome Extension presence & incoming auto-scrolled Pinterest pin batches
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || !event.data || !event.data.type) return;

      if (event.data.type === 'P2P_EXTENSION_READY') {
        setExtensionReady(true);
        return;
      }

      if (event.data.type === 'P2P_EXTENSION_IMPORT_PINS') {
        const payload = event.data.payload as {
          pins?: Array<{
            pinId: string;
            pinUrl: string;
            imageUrl: string;
            title: string;
            description: string;
            mediaType?: 'video' | 'image';
            videoUrl?: string;
          }>;
          boardName?: string;
        };
        const incoming = payload?.pins || [];
        if (incoming.length === 0) return;

        const boardName = payload.boardName || 'Pinterest Extension Import';
        const boardId = `ext_${boardName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32)}`;
        const board: Board = {
          id: boardId,
          name: boardName,
          handle: `${incoming.length} diverse pins (Extension)`,
          url: incoming[0].pinUrl,
          source: 'public',
          pinCount: incoming.length,
          lastSyncedAt: new Date().toISOString(),
        };

        const existingIds = new Set(recipes.map((r) => r.id));
        const pendingPins: RawPin[] = [];
        for (const p of incoming) {
          const canonicalId = p.pinId.startsWith('pin_') ? p.pinId : `pin_${p.pinId}`;
          if (existingIds.has(canonicalId)) continue;
          pendingPins.push({
            pinId: p.pinId,
            boardId,
            title: p.title || 'Pinterest Recipe Pin',
            description: p.description || '',
            pinUrl: p.pinUrl,
            mediaType: p.videoUrl || p.mediaType === 'video' ? 'video' : 'image',
            imageUrl: p.imageUrl || '',
            videoUrl: p.videoUrl,
            creator: 'Pinterest Saved',
          });
        }

        setImportOpen(true);
        notify(`Received ${incoming.length} pins from Chrome Extension — extracting ${pendingPins.length} new...`);
        const controller = new AbortController();
        abortControllerRef.current = controller;
        runBatchExtraction(board, [], pendingPins, false, controller);
      }
    };

    window.addEventListener('message', onMessage);
    window.postMessage({ type: 'P2P_WEBAPP_PING' }, '*');
    return () => window.removeEventListener('message', onMessage);
  }, [notify, recipes, runBatchExtraction]);

  // Persist servingsOverride & hidePantry strictly in this device's localStorage (no cloud sync!)
  useEffect(() => {
    if (!stateHydratedRef.current) return;
    try {
      localStorage.setItem(LS_SERVINGS, JSON.stringify(servingsOverride));
      localStorage.setItem(LS_HIDE_PANTRY, String(hidePantry));
    } catch {
      // ignore storage errors
    }
  }, [servingsOverride, hidePantry]);

  const handleImportPrivateData = useCallback(
    (incoming: {
      boards: Board[];
      recipes: Recipe[];
      state?: Partial<PlannerUserState> | null;
    }) => {
      let addedBoards = 0;
      let addedRecipes = 0;

      if (incoming.boards.length > 0) {
        setBoards((prev) => {
          const map = new Map(prev.map((b) => [b.id, b]));
          for (const b of incoming.boards) {
            if (!b || !b.id) continue;
            if (!map.has(b.id)) addedBoards++;
            map.set(b.id, b);
          }
          const next = Array.from(map.values());
          persistLocalBoards(next);
          return next;
        });
      }

      if (incoming.recipes.length > 0) {
        setRecipes((prev) => {
          const map = new Map<string, Recipe>();
          for (const r of incoming.recipes) {
            if (!r || !r.id) continue;
            map.set(r.id, r);
          }
          for (const r of prev) {
            if (!map.has(r.id)) map.set(r.id, r);
          }
          addedRecipes = incoming.recipes.filter((r) => r && r.id).length;
          const next = Array.from(map.values());
          persistLocalRecipes(next);
          return next;
        });
      }

      if (incoming.state) {
        const s = incoming.state;
        if (Array.isArray(s.selectedIds)) {
          setSelectedIds(s.selectedIds);
          localStorage.setItem(LS_SELECTED, JSON.stringify(s.selectedIds));
        }
        if (s.servingsOverride && typeof s.servingsOverride === 'object') {
          setServingsOverride(s.servingsOverride);
          localStorage.setItem(LS_SERVINGS, JSON.stringify(s.servingsOverride));
        }
        if (Array.isArray(s.madeItIds)) {
          setMadeItIds(new Set(s.madeItIds));
          localStorage.setItem(LS_MADE_IT, JSON.stringify(s.madeItIds));
        }
        if (Array.isArray(s.checkedKeys)) {
          setCheckedKeys(new Set(s.checkedKeys));
          localStorage.setItem(LS_PANTRY_CHECKED, JSON.stringify(s.checkedKeys));
        }
        if (typeof s.currentStore === 'string' && s.currentStore) {
          setCurrentStore(s.currentStore);
          localStorage.setItem(LS_STORE, s.currentStore);
        }
        if (Array.isArray(s.customStores)) {
          setCustomStores(s.customStores);
          localStorage.setItem(LS_CUSTOM_STORES, JSON.stringify(s.customStores));
        }
        if (typeof s.hidePantry === 'boolean') {
          setHidePantry(s.hidePantry);
          localStorage.setItem(LS_HIDE_PANTRY, String(s.hidePantry));
        }
      }

      return { addedRecipes, addedBoards };
    },
    [persistLocalBoards, persistLocalRecipes],
  );

  const handleBuildLocalBackup = useCallback((): LocalBackupPayload => {
    const customBoards = boards.filter((b) => b.source !== 'curated');
    let editedCurated: Recipe[] = [];
    try {
      editedCurated = JSON.parse(localStorage.getItem(LS_EDITED_CURATED) || '[]') as Recipe[];
    } catch {
      editedCurated = [];
    }
    const editedIds = new Set(editedCurated.map((r) => r.id));
    const privateRecipes = recipes.filter((r) => r.sourceType !== 'curated' || editedIds.has(r.id));

    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      boards: customBoards,
      recipes: privateRecipes,
      state: {
        selectedIds,
        servingsOverride,
        madeItIds: Array.from(madeItIds),
        checkedKeys: Array.from(checkedKeys),
        currentStore,
        customStores,
        hidePantry,
      },
    };
  }, [
    boards,
    recipes,
    selectedIds,
    servingsOverride,
    madeItIds,
    checkedKeys,
    currentStore,
    customStores,
    hidePantry,
  ]);

  const handleForceExtractSkipped = useCallback(
    async (skippedRecipe: Recipe) => {
      notify(`Extracting "${skippedRecipe.title}"...`);
      try {
        const pin: RawPin = {
          pinId: skippedRecipe.id.replace(/^pin_/, ''),
          boardId: skippedRecipe.boardId,
          title: skippedRecipe.title,
          description: skippedRecipe.rawCaption || '',
          pinUrl: skippedRecipe.sourcePinUrl,
          outboundUrl: skippedRecipe.outboundUrl,
          mediaType: skippedRecipe.sourceType === 'video' ? 'video' : 'image',
          imageUrl: skippedRecipe.imageUrl,
          videoUrl: skippedRecipe.videoUrl,
          creator: skippedRecipe.creator,
        };
        const res = await fetch('/api/pins/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin, forceExtract: true }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to extract');
        mergeRecipeIntoState(data.recipe);
        notify(`Added "${data.recipe.title}" to your meal planner`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not force extract pin');
      }
    },
    [mergeRecipeIntoState, notify],
  );

  const handleSaveRecipeEdits = useCallback(
    async (updated: Recipe) => {
      // Local-Only Device Mode: save recipe edits strictly on this device (never sent to a shared DB).
      mergeRecipeIntoState(updated, updated.sourceType === 'curated');
      notify('Saved recipe changes on this device');
    },
    [mergeRecipeIntoState, notify],
  );

  // Scoped recipes (by board)
  const boardScopedRecipes = useMemo(() => {
    if (activeBoardId === 'all') return recipes;
    return recipes.filter((r) => r.boardId === activeBoardId);
  }, [recipes, activeBoardId]);

  const readyRecipes = useMemo(
    () => boardScopedRecipes.filter((r) => r.status === 'ready'),
    [boardScopedRecipes],
  );

  const skippedRecipes = useMemo(
    () => boardScopedRecipes.filter((r) => r.status === 'skipped_non_recipe'),
    [boardScopedRecipes],
  );

  const madeCount = useMemo(
    () => readyRecipes.filter((r) => madeItIds.has(r.id)).length,
    [readyRecipes, madeItIds],
  );

  const toTryCount = readyRecipes.length - madeCount;

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: readyRecipes.length };
    for (const cat of RECIPE_CATEGORIES) {
      counts[cat] = readyRecipes.filter((r) => r.category === cat).length;
    }
    return counts;
  }, [readyRecipes]);

  const foodTabCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const tab of FOOD_TABS) {
      counts[tab.id] = readyRecipes.filter((r) => tab.matches(r)).length;
    }
    return counts;
  }, [readyRecipes]);

  const filteredRecipes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const activeFoodDef = activeFoodTab === 'all' ? null : FOOD_TABS.find((t) => t.id === activeFoodTab) || null;
    return readyRecipes.filter((r) => {
      if (activeCategory !== 'all' && r.category !== activeCategory) return false;
      if (activeFoodDef && !activeFoodDef.matches(r)) return false;
      if (mediaFilter === 'video' && r.sourceType !== 'video') return false;
      if (mediaFilter === 'quick' && r.prepMinutes + r.cookMinutes > 25) return false;
      if (cookedFilter === 'to_try' && madeItIds.has(r.id)) return false;
      if (cookedFilter === 'made' && !madeItIds.has(r.id)) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.creator.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(q)) ||
        r.ingredients.some((i) => i.name.toLowerCase().includes(q))
      );
    });
  }, [readyRecipes, activeCategory, activeFoodTab, mediaFilter, cookedFilter, madeItIds, searchQuery]);

  const printBasket = useMemo(
    () => consolidateBasket(recipes, selectedIds, servingsOverride),
    [recipes, selectedIds, servingsOverride],
  );

  const selectedRecipesForPrint = useMemo(() => {
    const idSet = new Set(selectedIds);
    return recipes.filter((r) => idSet.has(r.id) && r.status === 'ready');
  }, [recipes, selectedIds]);

  const activeBoardLabel = useMemo(() => {
    if (activeBoardId === 'all') return `All Boards (${boards.length})`;
    return boards.find((b) => b.id === activeBoardId)?.name || 'Selected Board';
  }, [activeBoardId, boards]);

  const activeStoreConfig = useMemo(
    () => resolveStore(currentStore, customStores),
    [currentStore, customStores],
  );

  const activeRecipe = useMemo(
    () => recipes.find((r) => r.id === activeRecipeId) || null,
    [recipes, activeRecipeId],
  );

  const activeExtractingItems = useMemo(
    () => progressItems.filter((p) => p.state === 'extracting' || p.state === 'queued'),
    [progressItems],
  );

  const handlePickFive = () => {
    const TARGET_COUNT = 5;
    const basePool = filteredRecipes.length > 0 ? filteredRecipes : readyRecipes;
    const currentSet = new Set(selectedIds);

    // Strictly separate untried vs already-made so untried meals ALWAYS come first
    const untriedFresh = basePool.filter((r) => !madeItIds.has(r.id) && !currentSet.has(r.id));
    const untriedCurrent = basePool.filter((r) => !madeItIds.has(r.id) && currentSet.has(r.id));
    const madeRepeats = basePool.filter((r) => madeItIds.has(r.id) && !currentSet.has(r.id));

    const pickWithDiversity = (pool: Recipe[], alreadyPicked: Recipe[], limit: number) => {
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      const seenCats = new Set(alreadyPicked.map((p) => p.category));
      for (const r of shuffled) {
        if (alreadyPicked.length >= limit) break;
        if (!seenCats.has(r.category) && !alreadyPicked.some((p) => p.id === r.id)) {
          alreadyPicked.push(r);
          seenCats.add(r.category);
        }
      }
      for (const r of shuffled) {
        if (alreadyPicked.length >= limit) break;
        if (!alreadyPicked.some((p) => p.id === r.id)) {
          alreadyPicked.push(r);
        }
      }
    };

    const picked: Recipe[] = [];
    // 1. Fresh untried meals you haven't picked right now
    pickWithDiversity(untriedFresh, picked, TARGET_COUNT);
    // 2. Any other untried meals if < 5 fresh untried exist
    if (picked.length < TARGET_COUNT) {
      pickWithDiversity(untriedCurrent, picked, TARGET_COUNT);
    }
    const untriedPickedCount = picked.length;
    // 3. Only if total untried < 5, top up with already-made favourites
    if (picked.length < TARGET_COUNT && madeRepeats.length > 0) {
      pickWithDiversity(madeRepeats, picked, TARGET_COUNT);
    }

    const nextIds = picked.map((r) => r.id);
    setSelectedIds(nextIds);
    localStorage.setItem(LS_SELECTED, JSON.stringify(nextIds));

    if (untriedPickedCount === nextIds.length) {
      notify(`Picked ${nextIds.length} new meals you haven't made yet`);
    } else if (untriedPickedCount > 0) {
      notify(
        `Picked all ${untriedPickedCount} remaining new meals + ${nextIds.length - untriedPickedCount} favourites`,
      );
    } else {
      notify(`You've made them all! Picked ${nextIds.length} favourites`);
    }
  };

  const handleClearSelection = () => {
    setSelectedIds([]);
    localStorage.setItem(LS_SELECTED, JSON.stringify([]));
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Slim Sticky Editorial Header */}
      <header className="no-print sticky top-0 z-40 border-b border-[#E8E1D7] bg-[#FAF7F2]/94 backdrop-blur-md">
        <div className="mx-auto flex h-14 sm:h-16 max-w-[1380px] items-center justify-between gap-2 px-3.5 sm:px-6 lg:px-8">
          {/* Brand + Desktop Board Switcher */}
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt="Pin2Plate logo"
                className="h-8 w-8 sm:h-10 sm:w-10 shrink-0 object-contain"
              />
              <div className="leading-none">
                <div className="flex items-center gap-1.5">
                  <span className="font-serif text-lg sm:text-xl font-bold tracking-tight text-[#1C1917]">
                    Pin<span className="text-[#D93B22]">2</span>Plate
                  </span>
                  <span className="hidden sm:inline-flex items-center rounded-full border border-[#1C1917] bg-white px-2 py-0.5 font-serif text-[10px] font-bold tracking-wide text-[#1C1917]">
                    P<span className="text-[#D93B22]">2</span>P
                  </span>
                </div>
                <p className="hidden sm:block text-[11px] text-[#8A8177] mt-0.5">
                  Saved pins to dinner plans &amp; shopping lists
                </p>
              </div>
            </div>

            <div className="hidden md:block h-6 w-px bg-[#E8E1D7]" />

            {/* Desktop Board Switcher Dropdown */}
            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() => setBoardMenuOpen((v) => !v)}
                className="inline-flex items-center gap-2 rounded-xl border border-[#E8E1D7] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C1917] shadow-xs transition-colors hover:border-[#CFC3B4]"
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#2D6A4F]" />
                <span className="max-w-[180px] truncate">{activeBoardLabel}</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#8A8177]" />
              </button>

              {boardMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setBoardMenuOpen(false)}
                  />
                  <div className="absolute left-0 mt-2 z-40 w-64 overflow-hidden rounded-2xl border border-[#E8E1D7] bg-white p-1.5 shadow-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveBoardId('all');
                        setBoardMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold ${
                        activeBoardId === 'all'
                          ? 'bg-[#FAF7F2] text-[#D93B22]'
                          : 'text-[#443E38] hover:bg-[#FAF7F2]'
                      }`}
                    >
                      <span>All Boards</span>
                      <span className="text-[11px] text-[#8A8177] tabular-nums">
                        {recipes.filter((r) => r.status === 'ready').length}
                      </span>
                    </button>
                    <div className="my-1 h-px bg-[#EFE8DF]" />
                    {boards.map((board) => (
                      <button
                        key={board.id}
                        type="button"
                        onClick={() => {
                          setActiveBoardId(board.id);
                          setBoardMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold ${
                          activeBoardId === board.id
                            ? 'bg-[#FAF7F2] text-[#D93B22]'
                            : 'text-[#443E38] hover:bg-[#FAF7F2]'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <p className="truncate">{board.name}</p>
                          {board.handle && (
                            <p className="truncate text-[10px] font-normal text-[#8A8177]">
                              {board.handle}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 text-[11px] text-[#8A8177] tabular-nums">
                          {recipes.filter((r) => r.boardId === board.id && r.status === 'ready').length}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPrivacyOpen(true)}
              title="Private on this device — tap for backup or recipe transfer"
              className="inline-flex items-center gap-1.5 rounded-xl sm:rounded-full border border-[#2D6A4F]/25 bg-[#F5F8F4] px-2.5 py-2 sm:py-1 text-[11px] font-semibold text-[#2D6A4F] hover:bg-[#EBF3EC] transition-colors"
            >
              <Lock className="h-3.5 w-3.5 sm:h-3 sm:w-3 shrink-0" />
              <span className="hidden sm:inline">Private to device</span>
            </button>
            {extracting && (
              <button
                type="button"
                onClick={handleCancelImport}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-red-300 bg-red-50 px-2.5 sm:px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span className="hidden sm:inline">Stop</span>
                <Square className="h-3 w-3 fill-current sm:hidden" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap rounded-xl bg-[#D93B22] px-2.5 sm:px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-all hover:bg-[#B82D17] active:scale-[0.98]"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span className="sm:hidden">Add</span>
              <span className="hidden sm:inline">Add Recipes</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileBasketOpen(true)}
              aria-label="Open Weekly Basket"
              className="lg:hidden inline-flex items-center gap-1.5 rounded-xl border border-[#DED5C8] bg-white px-2.5 py-2 text-xs font-bold text-[#1C1917]"
            >
              <ShoppingBasket className="h-4 w-4 text-[#D93B22]" />
              <span className="tabular-nums">{selectedIds.length}</span>
            </button>
          </div>
        </div>

        {/* Mobile Board Switcher Sub-Row (zero overlap on 360px-767px phones) */}
        <div className="md:hidden border-t border-[#EFE8DF] px-3.5 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-[#FCFBF8]/90">
          <button
            type="button"
            onClick={() => setActiveBoardId('all')}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-bold ${
              activeBoardId === 'all'
                ? 'bg-[#2D6A4F] text-white'
                : 'bg-white border border-[#E8E1D7] text-[#575049]'
            }`}
          >
            All Boards ({recipes.filter((r) => r.status === 'ready').length})
          </button>
          {boards.map((board) => (
            <button
              key={board.id}
              type="button"
              onClick={() => setActiveBoardId(board.id)}
              className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-semibold ${
                activeBoardId === board.id
                  ? 'bg-[#2D6A4F] text-white font-bold'
                  : 'bg-white border border-[#E8E1D7] text-[#575049]'
              }`}
            >
              {board.name} ({recipes.filter((r) => r.boardId === board.id && r.status === 'ready').length})
            </button>
          ))}
        </div>
      </header>

      {/* Compact Editorial Intro + Controls Strip */}
      <main className="mx-auto grid w-full max-w-[1380px] flex-1 grid-cols-1 items-start gap-5 sm:gap-7 px-3.5 pt-4 pb-28 sm:px-6 sm:pt-6 lg:grid-cols-12 lg:px-8 lg:pb-8">
        {/* LEFT COLUMN: Catalog (8 cols) */}
        <section className="no-print lg:col-span-8 space-y-4 sm:space-y-5">
          {/* Compact Top Heading + Quick Pick */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
            <div>
              <h1 className="font-serif text-xl sm:text-3xl font-semibold tracking-tight text-[#1C1917]">
                What&apos;s for dinner this week?
              </h1>
              <p className="mt-0.5 sm:mt-1 text-xs sm:text-sm text-[#6B645C]">
                Tap dishes to build your shopping list, or open any recipe to cook.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handlePickFive}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1C1917] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-all hover:bg-[#332E2A] active:scale-[0.98]"
              >
                <Dices className="h-4 w-4 text-[#F97316]" />
                {toTryCount >= 5 ? 'Pick 5 New Meals' : 'Pick 5 for Me'}
              </button>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="rounded-xl border border-[#DED5C8] bg-white px-3.5 py-2.5 text-xs font-bold text-[#575049] hover:bg-[#FAF7F2]"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Search & Clean Filter Bar */}
          <div className="rounded-2xl border border-[#E8E1D7] bg-white p-3 sm:p-3.5 shadow-xs space-y-2.5 sm:space-y-3">
            <div className="flex flex-col sm:flex-row gap-2 sm:gap-2.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A89E91]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search dishes, ingredients, or creators..."
                  className="w-full rounded-xl border border-[#EFE8DF] bg-[#FCFBF8] py-2.5 pl-10 pr-9 text-base sm:text-sm text-[#1C1917] placeholder:text-[#A89E91] focus:border-[#D93B22] focus:bg-white focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#8A8177] hover:bg-[#FAF7F2]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Quick Filter Chips: Single scrollable row on phone, wrapped cleanly on desktop */}
              <div className="no-scrollbar flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setCookedFilter((v) => (v === 'to_try' ? 'all' : 'to_try'))}
                  className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                    cookedFilter === 'to_try'
                      ? 'border-[#D93B22] bg-[#D93B22] text-white'
                      : 'border-[#EFE8DF] bg-[#FCFBF8] text-[#575049] hover:border-[#D4C7B7]'
                  }`}
                >
                  To Try ({toTryCount})
                </button>
                <button
                  type="button"
                  onClick={() => setCookedFilter((v) => (v === 'made' ? 'all' : 'made'))}
                  className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                    cookedFilter === 'made'
                      ? 'border-[#2D6A4F] bg-[#2D6A4F] text-white'
                      : 'border-[#EFE8DF] bg-[#FCFBF8] text-[#575049] hover:border-[#D4C7B7]'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Made ({madeCount})
                </button>
                <button
                  type="button"
                  onClick={() => setMediaFilter((v) => (v === 'video' ? 'all' : 'video'))}
                  className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                    mediaFilter === 'video'
                      ? 'border-[#1C1917] bg-[#1C1917] text-white'
                      : 'border-[#EFE8DF] bg-[#FCFBF8] text-[#575049] hover:border-[#D4C7B7]'
                  }`}
                >
                  <Film className="h-3.5 w-3.5" />
                  Videos
                </button>
                <button
                  type="button"
                  onClick={() => setMediaFilter((v) => (v === 'quick' ? 'all' : 'quick'))}
                  className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                    mediaFilter === 'quick'
                      ? 'border-[#1C1917] bg-[#1C1917] text-white'
                      : 'border-[#EFE8DF] bg-[#FCFBF8] text-[#575049] hover:border-[#D4C7B7]'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  &lt;25m
                </button>
              </div>
            </div>

            {/* Category Pills */}
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  activeCategory === 'all'
                    ? 'bg-[#1C1917] text-white'
                    : 'bg-[#FAF7F2] text-[#575049] hover:bg-[#EFE8DF]'
                }`}
              >
                All Meals <span className="opacity-70 tabular-nums">({categoryCounts.all || 0})</span>
              </button>
              {RECIPE_CATEGORIES.map((cat) => {
                const count = categoryCounts[cat] || 0;
                if (count === 0 && activeCategory !== cat) return null;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      activeCategory === cat
                        ? 'bg-[#1C1917] text-white font-bold'
                        : 'bg-[#FAF7F2] text-[#575049] hover:bg-[#EFE8DF]'
                    }`}
                  >
                    {cat} <span className="opacity-70 tabular-nums">({count})</span>
                  </button>
                );
              })}
            </div>

            {/* Main Ingredient & Dish Type Tabs (Chicken, Beef, Seafood, Pasta, Rice, Veggie, Eggs) */}
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-t border-[#F4EFE7] pt-2.5">
              <button
                type="button"
                onClick={() => setActiveFoodTab('all')}
                className={`whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-bold transition-colors ${
                  activeFoodTab === 'all'
                    ? 'border-[#D93B22] bg-[#D93B22]/10 text-[#D93B22]'
                    : 'border-[#EFE8DF] bg-white text-[#6B645C] hover:border-[#D4C7B7]'
                }`}
              >
                Any Ingredient
              </button>
              {FOOD_TABS.map((tab) => {
                const count = foodTabCounts[tab.id] || 0;
                if (count === 0 && activeFoodTab !== tab.id) return null;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveFoodTab((prev) => (prev === tab.id ? 'all' : tab.id))}
                    className={`whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                      activeFoodTab === tab.id
                        ? 'border-[#D93B22] bg-[#D93B22] text-white font-bold'
                        : 'border-[#EFE8DF] bg-white text-[#575049] hover:border-[#D4C7B7]'
                    }`}
                  >
                    {tab.label} <span className="opacity-75 tabular-nums">({count})</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Results Summary Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-[#1C1917]">
                Showing {filteredRecipes.length} of {readyRecipes.length} recipes
              </span>
              {selectedIds.length > 0 && (
                <span className="rounded-full bg-[#D93B22]/12 px-2.5 py-0.5 font-bold text-[#D93B22] tabular-nums">
                  {selectedIds.length} selected
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              {skippedRecipes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSkippedDrawerOpen(true)}
                  className="inline-flex items-center gap-1 font-semibold text-amber-700 hover:underline"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {skippedRecipes.length} skipped pin{skippedRecipes.length === 1 ? '' : 's'}
                </button>
              )}
              <span className="hidden sm:inline text-[#8A8177]">
                Tap a card to add to list · Tick &ldquo;Made it&rdquo; once cooked
              </span>
            </div>
          </div>

          {/* Recipe Grid */}
          {filteredRecipes.length === 0 && activeExtractingItems.length === 0 ? (
            <div className="rounded-3xl border border-[#E8E1D7] bg-white px-6 py-14 text-center">
              <FilterX className="mx-auto h-9 w-9 text-[#A89E91]" />
              <p className="mt-3 font-serif text-lg font-semibold text-[#1C1917]">
                No matching recipes
              </p>
              <p className="mt-1 text-xs text-[#6B645C]">
                Try clearing a filter, or import more pins from your Pinterest board.
              </p>
              <div className="mt-4 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveCategory('all');
                    setActiveFoodTab('all');
                    setMediaFilter('all');
                    setCookedFilter('all');
                  }}
                  className="rounded-xl border border-[#DED5C8] bg-white px-4 py-2 text-xs font-bold text-[#1C1917] hover:bg-[#FAF7F2]"
                >
                  Reset Filters
                </button>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="rounded-xl bg-[#D93B22] px-4 py-2 text-xs font-bold text-white hover:bg-[#B82D17]"
                >
                  Import Pinterest Board
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              {activeExtractingItems.slice(0, 4).map((item) => (
                <ExtractingPinCard
                  key={item.pin.pinId}
                  pin={item.pin}
                  statusLabel={
                    item.state === 'extracting' ? 'Reading recipe...' : 'Waiting...'
                  }
                />
              ))}

              {filteredRecipes.map((recipe) => (
                <RecipeCard
                  key={recipe.id}
                  recipe={recipe}
                  selected={selectedIds.includes(recipe.id)}
                  madeIt={madeItIds.has(recipe.id)}
                  onToggleSelect={toggleSelectRecipe}
                  onToggleMadeIt={toggleMadeIt}
                  onOpenPlan={(r) => setActiveRecipeId(r.id)}
                />
              ))}
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: Sticky Consolidated Basket (4 cols) */}
        <aside className="no-print hidden lg:block lg:col-span-4 lg:sticky lg:top-20">
          <BasketPanel
            recipes={recipes}
            selectedIds={selectedIds}
            servingsOverride={servingsOverride}
            currentStore={currentStore}
            customStores={customStores}
            hidePantry={hidePantry}
            checkedKeys={checkedKeys}
            extensionReady={extensionReady}
            onSelectStore={handleSelectStore}
            onAddCustomStore={handleAddCustomStore}
            onDeleteCustomStore={handleDeleteCustomStore}
            onToggleHidePantry={setHidePantry}
            onToggleItemChecked={handleToggleItemChecked}
            onRemoveRecipe={toggleSelectRecipe}
            onOpenPlan={(r) => setActiveRecipeId(r.id)}
            onNotify={notify}
          />
        </aside>
      </main>

      {/* Mobile Floating Sticky Basket Bar */}
      {selectedIds.length > 0 && !mobileBasketOpen && !activeRecipe && !importOpen && (
        <div className="no-print fixed inset-x-3.5 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileBasketOpen(true)}
            className="flex w-full items-center justify-between gap-2 rounded-2xl bg-[#1C1917] px-4 py-3 text-white shadow-2xl active:scale-[0.99] transition-transform"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#D93B22]">
                <ShoppingBasket className="h-4 w-4 text-white" />
              </div>
              <div className="text-left min-w-0">
                <p className="text-xs font-bold leading-tight truncate">
                  Shopping List ({selectedIds.length} meal{selectedIds.length === 1 ? '' : 's'})
                </p>
                <p className="text-[11px] text-white/70 tabular-nums truncate">
                  {printBasket.totalIngredients} items · {activeStoreConfig.name}
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold">
              Open
            </span>
          </button>
        </div>
      )}

      {/* Mobile Basket Slide-Up Sheet (Single Clean Scroll — Zero Nested Scroll Traps!) */}
      {mobileBasketOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-end bg-[#1C1917]/60 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileBasketOpen(false)}
        >
          <div
            className="flex h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Grab handle */}
            <div className="flex justify-center pt-2.5 pb-1 bg-[#FCFBF8] shrink-0">
              <span className="h-1 w-10 rounded-full bg-[#DED5C8]" />
            </div>

            {/* Sticky Sheet Header */}
            <div className="shrink-0 flex items-center justify-between border-b border-[#EFE8DF] bg-[#FCFBF8] px-4 pb-3 pt-1">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D93B22]/10 text-[#D93B22]">
                  <ShoppingBasket className="h-4 w-4" />
                </div>
                <div>
                  <span className="font-serif text-lg font-semibold text-[#1C1917] leading-tight block">
                    Shopping List
                  </span>
                  <span className="text-[11px] text-[#6B645C]">
                    {selectedIds.length} meal{selectedIds.length === 1 ? '' : 's'} · {activeStoreConfig.name}
                  </span>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close shopping list"
                onClick={() => setMobileBasketOpen(false)}
                className="rounded-xl bg-white p-2 text-[#6B645C] border border-[#E8E1D7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Single Vertical Scroll Area */}
            <div className="thin-scroll flex-1 overflow-y-auto">
              <BasketPanel
                recipes={recipes}
                selectedIds={selectedIds}
                servingsOverride={servingsOverride}
                currentStore={currentStore}
                customStores={customStores}
                hidePantry={hidePantry}
                checkedKeys={checkedKeys}
                extensionReady={extensionReady}
                inMobileSheet
                onSelectStore={handleSelectStore}
                onAddCustomStore={handleAddCustomStore}
                onDeleteCustomStore={handleDeleteCustomStore}
                onToggleHidePantry={setHidePantry}
                onToggleItemChecked={handleToggleItemChecked}
                onRemoveRecipe={toggleSelectRecipe}
                onOpenPlan={(r) => {
                  setMobileBasketOpen(false);
                  setActiveRecipeId(r.id);
                }}
                onNotify={notify}
              />
            </div>
          </div>
        </div>
      )}

      {/* Skipped Non-Recipe Pins Drawer */}
      {skippedDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#1C1917]/50 backdrop-blur-sm"
          onClick={() => setSkippedDrawerOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#EFE8DF] px-5 py-4">
              <div>
                <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
                  Skipped Pins
                </h2>
                <p className="text-xs text-[#6B645C]">
                  Pins that didn&apos;t look like recipes (like food charts or tips).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSkippedDrawerOpen(false)}
                className="rounded-xl p-1.5 text-[#8A8177] hover:bg-[#FAF7F2]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="thin-scroll flex-1 overflow-y-auto p-5 space-y-3">
              {skippedRecipes.map((r) => (
                <div
                  key={r.id}
                  className="flex items-start gap-3 rounded-2xl border border-[#EFE8DF] bg-[#FCFBF8] p-3"
                >
                  {r.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.imageUrl} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#1C1917] line-clamp-2">{r.title}</p>
                    <p className="mt-0.5 text-[11px] text-[#8A8177] line-clamp-2">{r.summary}</p>
                    <button
                      type="button"
                      onClick={() => handleForceExtractSkipped(r)}
                      className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#1C1917] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#D93B22]"
                    >
                      <BookOpen className="h-3 w-3" />
                      Add Anyway
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Recipe Plan & Cook Mode Modal */}
      {activeRecipe && (
        <RecipePlanModal
          recipe={activeRecipe}
          servings={servingsOverride[activeRecipe.id] ?? activeRecipe.servings}
          selected={selectedIds.includes(activeRecipe.id)}
          madeIt={madeItIds.has(activeRecipe.id)}
          onClose={() => setActiveRecipeId(null)}
          onChangeServings={(id, nextServings) =>
            setServingsOverride((prev) => ({ ...prev, [id]: nextServings }))
          }
          onToggleSelect={toggleSelectRecipe}
          onToggleMadeIt={toggleMadeIt}
          onMarkMadeIt={markMadeIt}
          onStartTimer={handleStartTimer}
          onSaveEdits={handleSaveRecipeEdits}
          onReExtract={handleForceExtractSkipped}
        />
      )}

      {/* Add Recipes Modal */}
      <ImportModal
        open={importOpen}
        initialUrl={importInitialUrl}
        status={runtimeStatus}
        extensionReady={extensionReady}
        progressItems={progressItems}
        isRunning={extracting}
        onClose={() => setImportOpen(false)}
        onCancelImport={handleCancelImport}
        onStartSingleLinkImport={handleStartSingleLinkImport}
      />

      {/* Private Device Storage, Transfer & Backup Modal */}
      <DevicePrivacyModal
        open={privacyOpen}
        initialClaimToken={claimTokenFromUrl}
        localRecipeCount={recipes.filter((r) => r.sourceType !== 'curated').length}
        customShopCount={customStores.length}
        onImportPrivateData={handleImportPrivateData}
        onBuildBackup={handleBuildLocalBackup}
        onClose={() => setPrivacyOpen(false)}
        onNotify={notify}
      />

      {/* Floating Active Kitchen Timers */}
      <KitchenTimerBar timers={timers} onUpdateTimers={setTimers} />

      {/* Dedicated Ink-Friendly A4 Print Sheet (always prints cleanly regardless of viewport width) */}
      <section className="print-only p-2 text-[#111111]">
        <div className="border-b-2 border-[#111111] pb-3 mb-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="Pin2Plate" className="h-10 w-10 object-contain" />
            <div>
              <h1 className="font-serif text-2xl font-bold">Pin2Plate — Weekly Shopping List</h1>
              <p className="text-xs text-[#555555] mt-0.5">
                Store: <strong>{activeStoreConfig.name}</strong> ·{' '}
                {selectedRecipesForPrint.length} meal{selectedRecipesForPrint.length === 1 ? '' : 's'} ·{' '}
                {hidePantry ? 'Pantry staples hidden' : 'Including pantry staples'}
              </p>
            </div>
          </div>
          <span className="text-xs text-[#555555]">
            {new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
          </span>
        </div>

        {selectedRecipesForPrint.length > 0 && (
          <div className="mb-5 rounded-xl border border-[#cccccc] p-3">
            <h2 className="text-xs font-bold uppercase tracking-wider mb-1.5">This Week&apos;s Meals</h2>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
              {selectedRecipesForPrint.map((r) => (
                <li key={r.id}>
                  • <strong>{r.title}</strong> ({servingsOverride[r.id] ?? r.servings} servings)
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-2 gap-6">
          {Object.entries(printBasket.aisles).map(([aisle, items]) => {
            const visible = items.filter((item) => {
              if (checkedKeys.has(item.key)) return false;
              if (hidePantry && item.isPantry) return false;
              return true;
            });
            if (visible.length === 0) return null;
            return (
              <div key={aisle} className="break-inside-avoid mb-4">
                <h3 className="border-b border-[#999999] pb-1 mb-2 text-xs font-bold uppercase tracking-wider">
                  {aisle} ({visible.length})
                </h3>
                <ul className="space-y-1.5 text-xs">
                  {visible.map((item) => (
                    <li key={item.key} className="flex items-start gap-2">
                      <span className="inline-block mt-0.5 h-3.5 w-3.5 shrink-0 border border-[#333333] rounded-[2px]" />
                      <div>
                        <span className="font-semibold">{item.name}</span>{' '}
                        <span className="font-bold">({item.combinedQty})</span>
                        <div className="text-[10px] text-[#666666]">{item.fromRecipes.join(', ')}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* Toast Notification (Top banner on phones so it never blocks the bottom basket bar!) */}
      {toast && (
        <div className="no-print fixed top-[max(4.25rem,calc(env(safe-area-inset-top)+3.75rem))] inset-x-4 sm:inset-x-auto sm:top-auto sm:bottom-5 sm:right-5 z-[65] flex items-center gap-2 rounded-2xl bg-[#1C1917] px-4 py-3 text-xs font-semibold text-white shadow-xl">
          <ChefHat className="h-4 w-4 shrink-0 text-[#F97316]" />
          <span className="truncate">{toast}</span>
        </div>
      )}
    </div>
  );
}
