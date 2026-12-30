import "server-only";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { authorizeStaff, type StaffProfile } from "@/lib/staff-authorization";

export async function requireStaff(): Promise<StaffProfile> {
  const { userId } = await auth();

  return authorizeStaff(userId, (clerkUserId) =>
    prisma.staff.findUnique({
      where: { clerkUserId },
      select: { id: true, email: true, isActive: true },
    }),
  );
}
