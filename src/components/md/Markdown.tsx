import type { Root } from 'hast';
import { toJsxRuntime, type Components } from 'hast-util-to-jsx-runtime';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import type { ComponentProps, ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { Briefcase, ExternalLink, FlaskConical, Info, Lightbulb, MessageSquareQuote, TriangleAlert } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { getProblemMap } from '@/lib/content';
import { cn, hrefFor } from '@/lib/cn';
import { VideoEmbed } from './VideoEmbed';
import { Mermaid } from './Mermaid';
import { CodeBlock } from './CodeBlock';
import { QuestionCard } from './QuestionCard';
import { TaskItem } from './TaskItem';
import { ProblemChip } from './ProblemChip';

const CALLOUT = {
  note: { Icon: Info, box: 'border-info/25 bg-info/[0.06]', head: 'text-info' },
  tip: { Icon: Lightbulb, box: 'border-ok/25 bg-ok/[0.06]', head: 'text-ok' },
  warning: { Icon: TriangleAlert, box: 'border-warn/30 bg-warn/[0.06]', head: 'text-warn' },
  interview: { Icon: MessageSquareQuote, box: 'border-brand/35 bg-brand/[0.08]', head: 'text-brand-ink' },
  yourwork: { Icon: Briefcase, box: 'border-p1/30 bg-p1/[0.06]', head: 'text-p1' },
  example: { Icon: FlaskConical, box: 'border-p3/25 bg-p3/[0.05]', head: 'text-p3' },
} as const;

type AnyProps = Record<string, unknown> & { children?: ReactNode };

/** Renders a compiled content tree (hast JSON from generated/) as React. */
export async function Markdown({ tree, className, plain = false }: { tree: Root; className?: string; plain?: boolean }) {
  const t = await getTranslations('md');
  const problems = getProblemMap();

  const components = {
    a: ({ href, children, ...rest }: ComponentProps<'a'>) => {
      const linkCls = 'text-brand-ink border-b border-brand-ink/30 hover:border-brand-ink transition-colors no-underline';
      if (!href) return <a {...rest}>{children}</a>;
      const m = /^([a-z]+):(.+)$/.exec(href);
      if (m && m[1] === 'problem') {
        const p = problems.get(m[2]);
        return <ProblemChip slug={m[2]} difficulty={p?.difficulty}>{children}</ProblemChip>;
      }
      const internal = m ? hrefFor(m[1], m[2]) : null;
      if (internal) return <Link href={internal} className={linkCls}>{children}</Link>;
      if (href.startsWith('#') || href.startsWith('/')) return <a href={href} className={linkCls}>{children}</a>;
      return (
        <a href={href} target="_blank" rel="noopener noreferrer" className={cn(linkCls, 'inline-flex items-baseline gap-1')}>
          {children}
          <ExternalLink aria-hidden className="size-3.5 translate-y-0.5 opacity-70" />
        </a>
      );
    },
    callout: ({ kind, label, children }: AnyProps) => {
      const k = (String(kind) in CALLOUT ? String(kind) : 'note') as keyof typeof CALLOUT;
      const { Icon, box, head } = CALLOUT[k];
      return (
        <aside className={cn('my-6 rounded-2xl border px-4 py-3.5 sm:px-5', box)}>
          <div className={cn('flex items-center gap-2 text-sm font-semibold tracking-wide', head)}>
            <Icon aria-hidden className="size-4 shrink-0" />
            <span>{String(label || t(k))}</span>
          </div>
          <div className="mt-1.5 text-[0.97em] [&>*:first-child]:mt-1 [&>*:last-child]:mb-0">{children}</div>
        </aside>
      );
    },
    question: ({ label, qid, children }: AnyProps) => (
      <QuestionCard id={String(qid ?? '')} question={String(label ?? '')} labels={{ q: t('question'), show: t('showAnswer'), hide: t('hideAnswer') }}>
        {children}
      </QuestionCard>
    ),
    'video-embed': ({ vid, title, start }: AnyProps) => (
      <VideoEmbed id={String(vid)} title={String(title ?? '')} start={start ? Number(start) : undefined} playLabel={t('playVideo')} />
    ),
    'mermaid-diagram': ({ code }: AnyProps) => <Mermaid code={String(code ?? '')} errorLabel={t('diagramError')} />,
    codeblock: ({ lang, code, children }: AnyProps) => (
      <CodeBlock lang={String(lang ?? 'text')} code={String(code ?? '')} labels={{ copy: t('copy'), copied: t('copied') }}>
        {children}
      </CodeBlock>
    ),
    li: ({ children, className, ...rest }: AnyProps & { className?: string }) => {
      const taskId = rest['data-task'];
      if (taskId) return <TaskItem id={String(taskId)}>{children}</TaskItem>;
      return <li className={className}>{children}</li>;
    },
    input: (props: ComponentProps<'input'>) => (props.type === 'checkbox' ? null : <input {...props} />),
    table: ({ children }: AnyProps) => (
      <div className="not-prose-table my-6 overflow-x-auto rounded-xl border border-line">
        <table className="w-full">{children}</table>
      </div>
    ),
  } as unknown as Components;

  return (
    <div className={cn(plain ? '' : 'reading prose prose-invert', className)}>
      {toJsxRuntime(tree, { Fragment, jsx, jsxs, components })}
    </div>
  );
}
