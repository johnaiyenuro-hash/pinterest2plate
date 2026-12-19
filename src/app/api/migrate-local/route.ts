import { NextRequest, NextResponse } from 'next/server';
import {
  exportLegacyCloudData,
  isValidPrivateClaimToken,
  wipeLegacyCloudData,
} from '@/lib/storage';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      token?: string;
      wipeCloud?: boolean;
      wipeOnly?: boolean;
    };

    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (!isValidPrivateClaimToken(token)) {
      return NextResponse.json(
        { error: 'Invalid or missing private transfer code.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (body.wipeOnly) {
      const wiped = await wipeLegacyCloudData();
      return NextResponse.json(
        { ok: true, wiped },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const exported = await exportLegacyCloudData();
    let wiped: { deletedBoards: number; deletedRecipes: number; clearedState: boolean } | null = null;

    if (body.wipeCloud) {
      wiped = await wipeLegacyCloudData();
    }

    return NextResponse.json(
      {
        ok: true,
        boards: exported.boards,
        recipes: exported.recipes,
        state: exported.state,
        source: exported.source,
        wiped,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Migration request failed' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
