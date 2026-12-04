export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/** Route for an internal content link scheme (lesson:sql-joins → /learn/sql-joins). Locale is added by next-intl's Link. */
export function hrefFor(scheme: string, target: string): string | null {
  switch (scheme) {
    case 'lesson':
      return `/learn/${target}`;
    case 'guide':
      return `/guides/${target}`;
    case 'pattern':
      return `/dsa/pattern/${target}`;
    case 'problem':
      return `/dsa/problem/${target}`;
    case 'week':
      return `/plan/week/${Number(target)}`;
    case 'phase':
      return `/plan/phase/${Number(target)}`;
    default:
      return null;
  }
}
