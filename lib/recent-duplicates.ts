import type { ServiceType } from "../generated/prisma/enums.ts";

export type DuplicateSource = { id: string; phone: string; serviceType: ServiceType; createdAt: Date };
export type DuplicateSummary = { count: number; ids: string[]; windowHours: number };

export function duplicateWhere(source: DuplicateSource, windowHours: number) {
  const span = windowHours * 60 * 60 * 1000;
  return {
    id: { not: source.id }, phone: source.phone, serviceType: source.serviceType,
    createdAt: { gte: new Date(source.createdAt.getTime() - span), lte: new Date(source.createdAt.getTime() + span) },
  } as const;
}

export function duplicateWindowHours(env: Record<string, string | undefined> = process.env): number {
  const raw = env.DUPLICATE_WINDOW_HOURS;
  if (raw === undefined) return 24;
  if (!/^[1-9]\d*$/.test(raw) || Number(raw) > 720) throw new Error("Invalid duplicate window");
  return Number(raw);
}
