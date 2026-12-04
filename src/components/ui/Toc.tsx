'use client';

import { useEffect, useState } from 'react';
import type { TocItem } from '@/lib/types';
import { cn } from '@/lib/cn';

/** Sticky table of contents with the current section highlighted, plus a reading progress bar. */
export function Toc({ items, title }: { items: TocItem[]; title: string }) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter(Boolean) as HTMLElement[];
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: '-80px 0px -70% 0px' },
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [items]);
  if (!items.length) return null;
  return (
    <nav className="text-sm">
      <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">{title}</div>
      <ul className="space-y-1 border-l border-line">
        {items.map((i) => (
          <li key={i.id}>
            <a
              href={`#${i.id}`}
              className={cn(
                '-ml-px block border-l py-1 pr-2 transition-colors',
                i.depth === 3 ? 'pl-6 text-[13px]' : 'pl-3',
                active === i.id ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink-2',
              )}
            >
              {i.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function ReadingProgress() {
  const [p, setP] = useState(0);
  useEffect(() => {
    const on = () => {
      const h = document.documentElement;
      const max = h.scrollHeight - h.clientHeight;
      setP(max > 0 ? h.scrollTop / max : 0);
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <div className="fixed inset-x-0 top-0 z-40 h-0.5 bg-transparent">
      <div className="h-full bg-gradient-to-r from-brand via-fuchsia-500 to-ok" style={{ width: `${p * 100}%` }} />
    </div>
  );
}
