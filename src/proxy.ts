import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from './i18n/routing';
import { AUTH_COOKIE, expectedToken } from './lib/auth';

const intl = createMiddleware(routing);

/**
 * 1) Password gate: if SITE_PASSWORD is set, every page and the sync API need the auth cookie.
 * 2) Locale routing (next-intl): /today → /en/today, and so on.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const password = process.env.SITE_PASSWORD;

  if (password) {
    const isLogin = /^\/(en|hi)\/login\/?$/.test(pathname) || pathname === '/api/login';
    const token = request.cookies.get(AUTH_COOKIE)?.value;
    const ok = token && token === (await expectedToken(password));
    if (!ok && !isLogin) {
      if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
      const locale = pathname.split('/')[1] === 'hi' ? 'hi' : 'en';
      const url = request.nextUrl.clone();
      url.pathname = `/${locale}/login`;
      url.search = pathname === '/' || pathname === `/${locale}` ? '' : `?next=${encodeURIComponent(pathname)}`;
      return NextResponse.redirect(url);
    }
  }

  if (pathname.startsWith('/api/')) return NextResponse.next();
  return intl(request);
}

export const config = {
  // Everything except Next internals and static files (anything with a dot, e.g. /icon.svg).
  matcher: ['/((?!_next|_vercel|.*\\..*).*)'],
};
