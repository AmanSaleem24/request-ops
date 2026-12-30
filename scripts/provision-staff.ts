import { createClerkClient } from "@clerk/backend";
import { PrismaPg } from "@prisma/adapter-pg";
import { config } from "dotenv";
import { PrismaClient } from "../generated/prisma/client.ts";

config({ path: ".env.local", quiet: true });
config({ path: ".env", quiet: true });

function requiredEnvironmentVariable(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}

const databaseUrl = requiredEnvironmentVariable("DATABASE_URL");
const secretKey = requiredEnvironmentVariable("CLERK_SECRET_KEY");
const clerkUserId = requiredEnvironmentVariable("CLERK_USER_ID");

const clerk = createClerkClient({ secretKey });
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

async function main(): Promise<void> {
  const user = await clerk.users.getUser(clerkUserId);
  const primaryEmail = user.emailAddresses.find(
    (email) =>
      email.id === user.primaryEmailAddressId &&
      email.verification?.status === "verified",
  );
  const email = primaryEmail?.emailAddress.trim().toLowerCase();

  if (user.id !== clerkUserId || !email) {
    throw new Error("Clerk user must have a verified primary email address");
  }

  const staff = await prisma.staff.findUnique({
    where: { email },
    select: { id: true, clerkUserId: true, isActive: true },
  });
  if (!staff?.isActive) {
    throw new Error(
      "No active, pre-approved Staff row matches this Clerk account",
    );
  }
  if (staff.clerkUserId && staff.clerkUserId !== clerkUserId) {
    throw new Error(
      "This Staff row is already linked to another Clerk account",
    );
  }

  const existingLink = await prisma.staff.findUnique({
    where: { clerkUserId },
    select: { id: true },
  });
  if (existingLink && existingLink.id !== staff.id) {
    throw new Error(
      "This Clerk account is already linked to another Staff row",
    );
  }

  if (staff.clerkUserId === clerkUserId) {
    console.log("Staff account is already linked.");
    return;
  }

  await prisma.staff.update({
    where: { id: staff.id },
    data: { clerkUserId },
  });
  console.log("Staff account linked to verified Clerk user.");
}

main()
  .catch((error: unknown) => {
    console.error("Staff provisioning failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
