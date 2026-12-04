import { BookOpen, CalendarDays, Code2, House, Layers, NotebookPen, Repeat, Settings, type LucideIcon } from 'lucide-react';

export interface NavItem {
  href: string;
  key: 'today' | 'plan' | 'learn' | 'dsa' | 'review' | 'guides' | 'log' | 'settings';
  Icon: LucideIcon;
  mobile?: boolean;
}

export const NAV: NavItem[] = [
  { href: '/', key: 'today', Icon: House, mobile: true },
  { href: '/plan', key: 'plan', Icon: CalendarDays, mobile: true },
  { href: '/learn', key: 'learn', Icon: BookOpen, mobile: true },
  { href: '/dsa', key: 'dsa', Icon: Code2, mobile: true },
  { href: '/review', key: 'review', Icon: Repeat, mobile: true },
  { href: '/guides', key: 'guides', Icon: Layers },
  { href: '/log', key: 'log', Icon: NotebookPen },
  { href: '/settings', key: 'settings', Icon: Settings },
];

export function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/' || pathname === '';
  return pathname === href || pathname.startsWith(href + '/');
}
