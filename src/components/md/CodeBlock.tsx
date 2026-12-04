'use client';

import { useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';

const LANG_LABEL: Record<string, string> = {
  python: 'Python', sql: 'SQL', typescript: 'TypeScript', tsx: 'TSX', javascript: 'JavaScript', jsx: 'JSX',
  bash: 'Shell', json: 'JSON', yaml: 'YAML', html: 'HTML', css: 'CSS', diff: 'Diff', http: 'HTTP', text: 'Text', toml: 'TOML', dockerfile: 'Dockerfile',
};

export function CodeBlock({ lang, code, labels, children }: { lang: string; code: string; labels: { copy: string; copied: string }; children: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked */
    }
  };
  return (
    <div className="not-prose group my-6 overflow-hidden rounded-2xl border border-line bg-[#0d1117]">
      <div className="flex items-center justify-between border-b border-line/70 bg-surface/70 px-4 py-1.5">
        <span className="font-mono text-xs uppercase tracking-wider text-muted">{LANG_LABEL[lang] ?? lang}</span>
        <button type="button" onClick={copy} className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted transition hover:bg-surface-3 hover:text-ink" aria-label={labels.copy}>
          {copied ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />}
          {copied ? labels.copied : labels.copy}
        </button>
      </div>
      <div className="overflow-x-auto px-4 py-3.5 font-mono text-[0.84rem] leading-relaxed [&_pre]:!m-0 [&_pre]:!p-0">{children}</div>
    </div>
  );
}
