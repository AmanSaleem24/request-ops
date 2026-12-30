import "server-only";
import { prisma } from "@/lib/prisma";
import { STAFF_REQUEST_PAGE_SIZE } from "@/lib/staff-request-pagination";
import { staffRequestWhere, type StaffRequestQuery } from "@/lib/staff-request-query";

export type StaffRequestRow = {
  id: string;
  name: string;
  phone: string;
  serviceType: string;
  city: string;
  area: string;
  preferredDate: string;
  language: string;
  status: string;
  createdAt: string;
};

export type StaffRequestPage = {
  requests: StaffRequestRow[];
  page: number;
  hasNextPage: boolean;
};

export async function listStaffRequests(query: StaffRequestQuery): Promise<StaffRequestPage> {
  const rows = await prisma.request.findMany({
    where: staffRequestWhere(query),
    select: {
      id: true,
      name: true,
      phone: true,
      serviceType: true,
      city: true,
      area: true,
      preferredDate: true,
      language: true,
      status: true,
      createdAt: true,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (query.page - 1) * STAFF_REQUEST_PAGE_SIZE,
    take: STAFF_REQUEST_PAGE_SIZE + 1,
  });

  return {
    requests: rows.slice(0, STAFF_REQUEST_PAGE_SIZE).map((row) => ({
      ...row,
      preferredDate: row.preferredDate.toISOString().slice(0, 10),
      createdAt: row.createdAt.toISOString(),
    })),
    page: query.page,
    hasNextPage: rows.length > STAFF_REQUEST_PAGE_SIZE,
  };
}
