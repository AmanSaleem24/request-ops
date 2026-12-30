import type { PrismaClient } from "../generated/prisma/client.ts";
import { RequestStatus } from "../generated/prisma/enums.ts";
import type { PublicRequestData } from "./request-validation.ts";

type TransactionRunner = Pick<PrismaClient, "$transaction">;

export async function createPublicRequest(
  input: PublicRequestData,
  db: TransactionRunner,
): Promise<string> {
  return db.$transaction(async (tx) => {
    const request = await tx.request.create({
      data: {
        name: input.name,
        phone: input.phone,
        serviceType: input.serviceType,
        city: input.city,
        area: input.area,
        // @db.Date stores the calendar date. Explicit UTC avoids local-time shifts.
        preferredDate: new Date(`${input.preferredDate}T00:00:00.000Z`),
        language: input.language,
        notes: input.notes || null,
        status: RequestStatus.NEW,
      },
      select: { id: true },
    });

    await tx.statusEvent.create({
      data: {
        requestId: request.id,
        fromStatus: null,
        toStatus: RequestStatus.NEW,
        changedById: null,
      },
    });

    return request.id;
  });
}
