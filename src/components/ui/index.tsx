import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export const PHASE_COLOR = ['text-p0', 'text-p1', 'text-p2', 'text-p3', 'text-p4'];
export const PHASE_BG = ['bg-p0', 'bg-p1', 'bg-p2', 'bg-p3', 'bg-p4'];
export const PHASE_SOFT = ['bg-p0/10 border-p0/25', 'bg-p1/10 border-p1/25', 'bg-p2/10 border-p2/25', 'bg-p3/10 border-p3/25', 'bg-p4/10 border-p4/25'];

export function PageHeader({ eyebrow, title, subtitle, children }: { eyebrow?: ReactNode; title: ReactNode; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-8 animate-rise">
      {eyebrow && <div className="mb-2 flex flex-wrap items-center gap-2 text-sm text-muted">{eyebrow}</div>}
      <h1 className="text-balance text-[1.9rem] font-semibold leading-tight tracking-tight text-ink sm:text-4xl">{title}</h1>
      {subtitle && <p className="mt-3 max-w-2xl text-pretty text-[1.05rem] text-ink-2">{subtitle}</p>}
      {children}
    </header>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('rounded-3xl border border-line bg-surface/70 p-5 shadow-[0_1px_0_0_rgba(255,255,255,0.03)_inset] sm:p-6', className)}>{children}</div>;
}

export function Pill({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={cn('inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-ink-2', className)}>{children}</span>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <h2 className="text-lg font-semibold tracking-tight text-ink">{children}</h2>
      {action}
    </div>
  );
}

export function Ring({ value, size = 56, stroke = 6, className, children }: { value: number; size?: number; stroke?: number; className?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className={cn('relative grid place-items-center', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-surface-3)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#ringGrad)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.2,0.8,0.2,1)' }}
        />
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#8b7cf6" />
            <stop offset="100%" stopColor="#34d399" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

export function Bar({ value, className }: { value: number; className?: string }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className={cn('h-1.5 overflow-hidden rounded-full bg-surface-3', className)}>
      <div className="h-full rounded-full bg-gradient-to-r from-brand to-ok transition-[width] duration-500" style={{ width: `${v * 100}%` }} />
    </div>
  );
}
