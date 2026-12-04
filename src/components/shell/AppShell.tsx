import type { ReactNode } from 'react';
import { Sidebar } from './Sidebar';
import { MobileBar, MobileTop } from './MobileNav';
import { Boot } from './Boot';
import { PlanProvider } from '@/components/providers/PlanContext';
import { getCardIndex, getManifest } from '@/lib/content';

export function AppShell({ children }: { children: ReactNode }) {
  const { plan } = getManifest();
  return (
    <PlanProvider value={{ start: plan.start, weeks: plan.weeks, cards: getCardIndex() }}>
      <Boot />
      <div className="mx-auto flex min-h-dvh max-w-[1500px]">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <MobileTop />
          <main className="flex-1 px-4 pb-28 pt-4 sm:px-6 lg:px-10 lg:pb-16 lg:pt-8">{children}</main>
        </div>
      </div>
      <MobileBar />
    </PlanProvider>
  );
}
