import { MealPlannerApp } from '@/components/MealPlannerApp';
import { DEFAULT_USER_STATE, getCuratedBoards, getCuratedRecipes } from '@/lib/storage';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  // Local-Only Device Mode: the server only provides built-in starter recipes.
  // Every user's imported recipes, edits, shopping list, and custom shops stay strictly on their own device.
  return (
    <MealPlannerApp
      initialBoards={getCuratedBoards()}
      initialRecipes={getCuratedRecipes()}
      initialUserState={{ ...DEFAULT_USER_STATE }}
      initialStorageMode="local-only"
    />
  );
}
