import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.ts";
import { RequestStatus, ServiceType } from "../generated/prisma/enums.ts";
import { parseStaffRequestPage } from "./staff-request-pagination.ts";

const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const filtersSchema = z.strictObject({
  page: z.unknown().optional(),
  status: z.preprocess(blankToUndefined, z.enum(RequestStatus).optional()),
  serviceType: z.preprocess(blankToUndefined, z.enum(ServiceType).optional()),
  city: z.preprocess(blankToUndefined, z.string().trim().max(100).optional()),
  area: z.preprocess(blankToUndefined, z.string().trim().max(150).optional()),
  search: z.preprocess(blankToUndefined, z.string().trim().max(100).optional()),
});

export type StaffRequestQuery = z.output<typeof filtersSchema> & {
  page: number;
};

export function parseStaffRequestQuery(input: Record<string, unknown>):
  | { success: true; data: StaffRequestQuery }
  | { success: false; code: "INVALID_PAGE" | "INVALID_FILTERS"; message: string } {
  const page = parseStaffRequestPage(input.page);
  if (page === null) {
    return {
      success: false,
      code: "INVALID_PAGE",
      message: "Page must be between 1 and 1000.",
    };
  }

  const filters = filtersSchema.safeParse(input);
  if (!filters.success) {
    return {
      success: false,
      code: "INVALID_FILTERS",
      message: "Choose valid request filters.",
    };
  }

  return { success: true, data: {
    page,
    status: filters.data.status,
    serviceType: filters.data.serviceType,
    city: filters.data.city,
    area: filters.data.area,
    search: filters.data.search,
  } };
}

export function staffRequestHref(query: StaffRequestQuery, page: number): string {
  const params = new URLSearchParams();
  if (query.status) params.set("status", query.status);
  if (query.serviceType) params.set("serviceType", query.serviceType);
  if (query.city) params.set("city", query.city);
  if (query.area) params.set("area", query.area);
  if (query.search) params.set("search", query.search);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/staff?${search}` : "/staff";
}

export function staffRequestWhere(query: StaffRequestQuery): Prisma.RequestWhereInput {
  return {
    ...(query.status && { status: query.status }),
    ...(query.serviceType && { serviceType: query.serviceType }),
    ...(query.city && {
      city: { contains: query.city, mode: "insensitive" },
    }),
    ...(query.area && {
      area: { contains: query.area, mode: "insensitive" },
    }),
    ...(query.search && {
      OR: [
        { name: { contains: query.search, mode: "insensitive" } },
        { phone: { contains: query.search } },
      ],
    }),
  };
}
