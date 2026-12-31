import "server-only";
import { prisma } from "@/lib/prisma";
import { requestDetailSelect } from "@/lib/staff-request-detail";

export function findStaffRequest(id: string) {
  return prisma.request.findUnique({ where: { id }, select: requestDetailSelect });
}
