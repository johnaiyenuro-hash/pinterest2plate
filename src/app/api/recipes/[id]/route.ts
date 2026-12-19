import { NextRequest, NextResponse } from 'next/server';
import { RecipeSchema } from '@/lib/types';

// Local-Only Device Mode: edits and deletions stay strictly on the user's own device.
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const validated = RecipeSchema.parse({
      ...body,
      id,
    });
    return NextResponse.json({ recipe: validated, storageMode: 'local-only' });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to validate recipe update' },
      { status: 400 },
    );
  }
}

export async function DELETE() {
  return NextResponse.json({ deleted: true, storageMode: 'local-only' });
}
