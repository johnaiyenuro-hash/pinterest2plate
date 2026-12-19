import { NextRequest, NextResponse } from 'next/server';
import { getCuratedBoards, getCuratedRecipes } from '@/lib/storage';
import { RecipeSchema } from '@/lib/types';

// Local-Only Device Mode: never expose or mutate shared cloud recipes.
export async function GET(req: NextRequest) {
  const boardId = req.nextUrl.searchParams.get('boardId') || undefined;
  const boards = getCuratedBoards();
  const all = getCuratedRecipes();
  const recipes = boardId && boardId !== 'all' ? all.filter((r) => r.boardId === boardId) : all;
  return NextResponse.json({ boards, recipes, storageMode: 'local-only' });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = RecipeSchema.parse(body);
    return NextResponse.json({ recipe: parsed, storageMode: 'local-only' }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid recipe payload' },
      { status: 400 },
    );
  }
}
