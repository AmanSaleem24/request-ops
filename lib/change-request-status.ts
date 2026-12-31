import "server-only";
import { prisma } from "@/lib/prisma";
import { transitionRequestStatusInTransaction, type StatusTransitionInput } from "@/lib/transition-request-status";

export function changeRequestStatus(input: StatusTransitionInput) {
  return prisma.$transaction((tx) => transitionRequestStatusInTransaction(tx, input));
}
