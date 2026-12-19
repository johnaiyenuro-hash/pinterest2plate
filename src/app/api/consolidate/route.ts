import { NextRequest, NextResponse } from 'next/server';
import { consolidateBasket } from '@/lib/consolidate';
import { getCuratedRecipes } from '@/lib/storage';
import { RecipeSchema, type Recipe } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      recipeIds?: string[];
      recipes?: unknown[];
      servingsOverride?: Record<string, number>;
    };

    const recipes: Recipe[] = Array.isArray(body.recipes)
      ? body.recipes
          .map((r) => RecipeSchema.safeParse(r))
          .filter((res): res is { success: true; data: Recipe } => res.success)
          .map((res) => res.data)
      : getCuratedRecipes();

    const basket = consolidateBasket(recipes, body.recipeIds || [], body.servingsOverride);
    return NextResponse.json(basket);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to consolidate basket' },
      { status: 400 },
    );
  }
}
