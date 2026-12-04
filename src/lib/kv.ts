import 'server-only';

/**
 * Minimal Upstash Redis REST client (also what Vercel's "Upstash for Redis" integration provides).
 * Set KV_REST_API_URL + KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN)
 * to turn on cross-device sync. Without them, progress stays in each browser.
 */
const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;

export const kvEnabled = Boolean(url && token);

async function command<T>(args: string[]): Promise<T> {
  const res = await fetch(url!, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
    cache: 'no-store',
  });
  const data = (await res.json()) as { result?: T; error?: string };
  if (!res.ok || data.error) throw new Error(data.error ?? `KV ${res.status}`);
  return data.result as T;
}

export async function kvGet(key: string): Promise<string | null> {
  return command<string | null>(['GET', key]);
}

export async function kvSet(key: string, value: string): Promise<void> {
  await command<string>(['SET', key, value]);
}
