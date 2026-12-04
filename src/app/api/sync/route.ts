import { NextResponse, type NextRequest } from 'next/server';
import { kvEnabled, kvGet, kvSet } from '@/lib/kv';
import { mergeStates, type State } from '@/lib/progress/merge';

const KEY = 'prepos:state';

async function readRemote(): Promise<State> {
  const raw = await kvGet(KEY);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as State;
  } catch {
    return {};
  }
}

export async function GET() {
  if (!kvEnabled) return NextResponse.json({ enabled: false });
  try {
    return NextResponse.json({ enabled: true, state: await readRemote() }, { headers: { 'cache-control': 'no-store' } });
  } catch (e) {
    return NextResponse.json({ enabled: true, error: (e as Error).message }, { status: 502 });
  }
}

export async function PUT(request: NextRequest) {
  if (!kvEnabled) return NextResponse.json({ enabled: false });
  const body = (await request.json().catch(() => null)) as { state?: State } | null;
  if (!body?.state || typeof body.state !== 'object') return NextResponse.json({ error: 'bad body' }, { status: 400 });
  const raw = JSON.stringify(body.state);
  if (raw.length > 2_000_000) return NextResponse.json({ error: 'too large' }, { status: 413 });
  try {
    const merged = mergeStates(await readRemote(), body.state);
    await kvSet(KEY, JSON.stringify(merged));
    return NextResponse.json({ enabled: true, state: merged });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
