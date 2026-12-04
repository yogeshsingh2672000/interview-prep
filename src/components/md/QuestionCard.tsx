'use client';

import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

/** A "Check yourself" question. The answer stays hidden until you've tried to answer out loud. */
export function QuestionCard({ id, question, labels, children }: { id: string; question: string; labels: { q: string; show: string; hide: string }; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div id={id ? `q-${id.split('#')[1]}` : undefined} className={cn('my-4 rounded-2xl border transition-colors', open ? 'border-brand/40 bg-brand/[0.05]' : 'border-line bg-surface/60 hover:border-line-2')}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-start gap-3 px-4 py-3.5 text-left sm:px-5">
        <span className="mt-0.5 shrink-0 rounded-md bg-brand/15 px-1.5 py-0.5 text-xs font-bold tracking-wider text-brand-ink">{labels.q}</span>
        <span className="flex-1 font-medium text-ink">{question}</span>
        <span className="mt-0.5 flex shrink-0 items-center gap-1 text-xs text-muted">
          <span className="hidden sm:inline">{open ? labels.hide : labels.show}</span>
          <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} />
        </span>
      </button>
      {open && <div className="animate-rise border-t border-line/70 px-4 pb-3 pt-1 sm:px-5 [&>*:last-child]:mb-1">{children}</div>}
    </div>
  );
}
