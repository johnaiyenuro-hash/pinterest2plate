import { NextResponse } from 'next/server';
import { DEFAULT_USER_STATE } from '@/lib/storage';

// Local-Only Device Mode: user state is never read from or written to a shared cloud database.
export async function GET() {
  return NextResponse.json({
    state: { ...DEFAULT_USER_STATE },
    storageMode: 'local-only',
  });
}

export async function PUT() {
  return NextResponse.json({
    state: { ...DEFAULT_USER_STATE },
    storageMode: 'local-only',
    note: 'Pin2Plate runs in Local-Only Device Mode; changes are stored privately in your browser.',
  });
}
