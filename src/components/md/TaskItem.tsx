'use client';

import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { setValue, useValue } from '@/lib/progress/store';
import { cn } from '@/lib/cn';

export function TaskCheck({ id, className }: { id: string; className?: string }) {
  const done = useValue<boolean>(`task:${id}`) === true;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      onClick={() => setValue(`task:${id}`, !done)}
      className={cn(
        'grid size-6 shrink-0 place-items-center rounded-lg border-2 transition-all duration-200',
        done ? 'border-ok bg-ok text-bg' : 'border-line-2 bg-surface hover:border-brand',
        className,
      )}
    >
      {done && <Check strokeWidth={3.5} className="tick-done size-3.5" />}
    </button>
  );
}

/** A checklist item from the markdown (`- [ ] …`), saved by its position id. */
export function TaskItem({ id, children }: { id: string; children: ReactNode }) {
  const done = useValue<boolean>(`task:${id}`) === true;
  return (
    <li className="task-list-item my-1 flex items-start gap-3 rounded-xl py-1.5 pl-0">
      <TaskCheck id={id} className="mt-[0.2em]" />
      <div className={cn('min-w-0 flex-1 transition-colors [&>p]:m-0', done && 'text-muted line-through decoration-muted/50')}>{children}</div>
    </li>
  );
}
