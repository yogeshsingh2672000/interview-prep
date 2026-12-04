'use client';

import { createContext, useContext, type ReactNode } from 'react';

export interface CardMeta { id: string; week: number | null; slug: string; type: string }
export interface PlanInfo { start: string; weeks: number; cards: CardMeta[] }

const Ctx = createContext<PlanInfo>({ start: '2026-12-07', weeks: 16, cards: [] });

export function PlanProvider({ value, children }: { value: PlanInfo; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePlan() {
  return useContext(Ctx);
}
