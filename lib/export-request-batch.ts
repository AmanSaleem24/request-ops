import "server-only";
import { prisma } from "@/lib/prisma";
import { exportWhere, type CsvCursor } from "@/lib/staff-csv-export";
import type { StaffRequestQuery } from "@/lib/staff-request-query";

export function exportRequestBatch(query: StaffRequestQuery, cursor?: CsvCursor) {
  return prisma.request.findMany({
    where: exportWhere(query, cursor),
    select: {
      id: true, name: true, phone: true, serviceType: true, city: true, area: true,
      preferredDate: true, language: true, status: true, createdAt: true, updatedAt: true,
      assignments: { select: { provider: { select: { name: true } } }, orderBy: [{ assignedAt: "desc" }, { id: "desc" }], take: 1 },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 200,
  });
}
