import "server-only";
import { prisma } from "@/lib/prisma";
import { assignProviderInTransaction, type AssignmentInput } from "@/lib/assign-provider";

export function createProviderAssignment(input: AssignmentInput) {
  return prisma.$transaction((tx) => assignProviderInTransaction(tx, input));
}
