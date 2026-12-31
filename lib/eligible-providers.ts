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
  const sameCity = provider.city.toLocaleLowerCase() === city.toLocaleLowerCase();
  const sameArea = provider.area.toLocaleLowerCase() === area.toLocaleLowerCase();
  return sameCity ? (sameArea ? 0 : 1) : 2;
}

export async function getProtectedEligibleProviders(
  context: { serviceType: ServiceType; city: string; area: string },
  getStaff: () => Promise<StaffProfile>,
  findProviders: (serviceType: ServiceType) => Promise<ProviderOption[]>,
): Promise<ProviderOption[]> {
  await getStaff();
  const providers = await findProviders(context.serviceType);
  return providers.sort((a, b) =>
    providerRank(a, context.city, context.area) - providerRank(b, context.city, context.area) ||
    a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
  );
}
