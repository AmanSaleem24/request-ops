import "server-only";
import { prisma } from "@/lib/prisma";
import { duplicateWhere, duplicateWindowHours, type DuplicateSource } from "@/lib/recent-duplicates";

export async function findRecentDuplicates(source: DuplicateSource) {
  const windowHours = duplicateWindowHours();
  const where = duplicateWhere(source, windowHours);
  const [count, rows] = await Promise.all([
    prisma.request.count({ where }),
    prisma.request.findMany({ where, select: { id: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 20 }),
  ]);
  return { count, ids: rows.map((row) => row.id), windowHours };
}
