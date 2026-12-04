export const AUTH_COOKIE = 'prepos_auth';

/** Cookie value for a given password: a SHA-256 digest, so the password itself never sits in the cookie. */
export async function expectedToken(password: string): Promise<string> {
  const salt = process.env.AUTH_SECRET ?? 'prep-os';
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
