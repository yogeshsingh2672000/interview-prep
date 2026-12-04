import { NextResponse, connection } from 'next/server';
import { getContentVersion } from '@/lib/content';

// Polled by the dev-only live reloader: when the markdown → JSON build finishes, the version changes.
export async function GET() {
  await connection();
  return NextResponse.json({ version: getContentVersion() }, { headers: { 'cache-control': 'no-store' } });
}
