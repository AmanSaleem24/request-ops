import type { ServiceType } from "../generated/prisma/enums.ts";
import type { StaffProfile } from "./staff-authorization.ts";

export type ProviderOption = {
  id: string;
  name: string;
  city: string;
  area: string;
  language: string;
};

export const eligibleProviderSelect = {
  id: true,
  name: true,
  city: true,
  area: true,
  language: true,
} as const;

export function eligibleProviderWhere(serviceType: ServiceType) {
  return { isActive: true, serviceType } as const;
}

export function alternativeProviders(providers: ProviderOption[], currentProviderId: string | null) {
  return providers.filter((provider) => provider.id !== currentProviderId);
}

export function providerRank(provider: ProviderOption, city: string, area: string): number {
  const sameCity = provider.city.trim().toLocaleLowerCase() === city.trim().toLocaleLowerCase();
  const sameArea = provider.area.trim().toLocaleLowerCase() === area.trim().toLocaleLowerCase();
  return sameCity ? (sameArea ? 0 : 1) : 2;
}

export function recommendationReason(provider: ProviderOption, context: { city: string; area: string; language?: string }): string {
  const location = providerRank(provider, context.city, context.area);
  const parts = [location === 0 ? "Same area" : location === 1 ? "Same city" : "Service match"];
  if (context.language && provider.language === context.language) parts.push("Preferred language");
  return parts.join(" · ");
}

export async function getProtectedEligibleProviders(
  context: { serviceType: ServiceType; city: string; area: string; language?: string },
  getStaff: () => Promise<StaffProfile>,
  findProviders: (serviceType: ServiceType) => Promise<ProviderOption[]>,
): Promise<ProviderOption[]> {
  await getStaff();
  const providers = await findProviders(context.serviceType);
  return providers.sort((a, b) =>
    providerRank(a, context.city, context.area) - providerRank(b, context.city, context.area) ||
    Number(Boolean(context.language && b.language === context.language)) - Number(Boolean(context.language && a.language === context.language)) ||
    a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
  );
}
