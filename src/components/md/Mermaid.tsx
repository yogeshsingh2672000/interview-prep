'use client';

import { useEffect, useId, useRef, useState } from 'react';

let ready: Promise<typeof import('mermaid').default> | null = null;

function loadMermaid() {
  ready ??= import('mermaid').then((m) => {
    const mermaid = m.default;
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'dark',
      fontFamily: 'var(--font-inter), ui-sans-serif, system-ui',
      themeVariables: {
        background: 'transparent',
        primaryColor: '#1f2330',
        primaryTextColor: '#e8eaf2',
        primaryBorderColor: '#8b7cf6',
        secondaryColor: '#181b25',
        tertiaryColor: '#12141c',
        lineColor: '#8a91a6',
        textColor: '#e8eaf2',
        noteBkgColor: '#2a2440',
        noteTextColor: '#e8eaf2',
        actorBkg: '#1f2330',
        actorBorder: '#8b7cf6',
        actorTextColor: '#e8eaf2',
        signalColor: '#b6bccd',
        signalTextColor: '#e8eaf2',
      },
    });
    return mermaid;
  });
  return ready;
}

/** Diagrams are drawn in the browser, and only on pages that have them (mermaid loads on demand). */
export function Mermaid({ code, errorLabel }: { code: string; errorLabel: string }) {
  const rawId = useId();
  const id = `mmd-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadMermaid()
      .then((mermaid) => mermaid.render(id, code))
      .then(({ svg }) => {
        if (!cancelled && host.current) host.current.innerHTML = svg;
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
        document.getElementById(`d${id}`)?.remove();
      });
    return () => {
      cancelled = true;
    };
  }, [code, id]);

  if (failed) {
    return (
      <div className="not-prose my-6 rounded-2xl border border-warn/30 bg-warn/[0.05] p-4">
        <p className="mb-2 text-sm text-warn">{errorLabel}</p>
        <pre className="overflow-x-auto text-xs text-ink-2">{code}</pre>
      </div>
    );
  }
  return (
    <div className="not-prose my-7 overflow-x-auto rounded-2xl border border-line bg-surface/60 p-4 sm:p-6">
      <div ref={host} className="mermaid-host flex min-h-24 justify-center">
        <div className="h-24 w-full animate-pulse rounded-xl bg-surface-2" />
      </div>
    </div>
  );
}
