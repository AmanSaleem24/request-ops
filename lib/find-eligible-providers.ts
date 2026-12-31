import "server-only";
import type { ServiceType } from "@/generated/prisma/enums";
import { eligibleProviderSelect, eligibleProviderWhere } from "@/lib/eligible-providers";
import { prisma } from "@/lib/prisma";

export function findEligibleProviders(serviceType: ServiceType) {
  return prisma.provider.findMany({
    where: eligibleProviderWhere(serviceType),
    select: eligibleProviderSelect,
  });
}
