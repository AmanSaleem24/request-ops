import { config } from "dotenv";
import { randomBytes, scryptSync } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { postgresStream } from "../lib/pg-stream.ts";
import {
  Language,
  PrismaClient,
  RequestStatus,
  ServiceType,
} from "../generated/prisma/client.ts";

config({ path: ".env.admin", quiet: true });

function requiredEnvironmentVariable(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} must be set before seeding`);
  return value;
}

const connectionString = requiredEnvironmentVariable("DATABASE_URL");
const staffEmail = requiredEnvironmentVariable("SEED_STAFF_EMAIL").toLowerCase();
const staffPassword = process.env.SEED_STAFF_PASSWORD ?? "";

if (!staffPassword) {
  throw new Error("SEED_STAFF_PASSWORD must be set before seeding");
}

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(staffEmail)) {
  throw new Error("SEED_STAFF_EMAIL must be a valid email address");
}
if (staffPassword.length < 12) {
  throw new Error("SEED_STAFF_PASSWORD must be at least 12 characters");
}

const adapter = new PrismaPg({ connectionString, stream: postgresStream(connectionString) });
const prisma = new PrismaClient({ adapter });

function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64);
  return `scrypt:${salt.toString("hex")}:${hash.toString("hex")}`;
}

function daysFromToday(days: number): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days));
}

async function main(): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.staff.upsert({
      where: { email: staffEmail },
      update: {},
      create: {
        email: staffEmail,
        passwordHash: hashPassword(staffPassword),
      },
    });

    const providers = [
      {
        id: "10000000-0000-4000-8000-000000000001",
        name: "Arjun Plumbing",
        phone: "9000000001",
        serviceType: ServiceType.PLUMBING,
        city: "Mumbai",
        area: "Andheri West",
        language: Language.HINDI,
      },
      {
        id: "10000000-0000-4000-8000-000000000002",
        name: "Bright Spark Electrical",
        phone: "9000000002",
        serviceType: ServiceType.ELECTRICAL,
        city: "Mumbai",
        area: "Bandra West",
        language: Language.ENGLISH,
      },
      {
        id: "10000000-0000-4000-8000-000000000003",
        name: "Neat Home Cleaning",
        phone: "9000000003",
        serviceType: ServiceType.CLEANING,
        city: "Pune",
        area: "Baner",
        language: Language.HINDI,
      },
      {
        id: "10000000-0000-4000-8000-000000000004",
        name: "Cool Air Repairs",
        phone: "9000000004",
        serviceType: ServiceType.AC_REPAIR,
        city: "Mumbai",
        area: "Andheri West",
        language: Language.ENGLISH,
      },
    ];

    for (const provider of providers) {
      await tx.provider.upsert({
        where: { id: provider.id },
        update: {},
        create: provider,
      });
    }

    const requests = [
      {
        id: "20000000-0000-4000-8000-000000000001",
        name: "Asha Mehta",
        phone: "9110000001",
        serviceType: ServiceType.PLUMBING,
        city: "Mumbai",
        area: "Andheri West",
        preferredDate: daysFromToday(2),
        language: Language.HINDI,
        notes: "Kitchen tap is leaking.",
      },
      {
        id: "20000000-0000-4000-8000-000000000002",
        name: "Rahul Verma",
        phone: "9110000002",
        serviceType: ServiceType.ELECTRICAL,
        city: "Mumbai",
        area: "Bandra West",
        preferredDate: daysFromToday(3),
        language: Language.ENGLISH,
        notes: "One bedroom socket is not working.",
      },
      {
        id: "20000000-0000-4000-8000-000000000003",
        name: "Neha Shah",
        phone: "9110000003",
        serviceType: ServiceType.CLEANING,
        city: "Pune",
        area: "Baner",
        preferredDate: daysFromToday(4),
        language: Language.HINDI,
        notes: null,
      },
    ];

    for (const request of requests) {
      await tx.request.upsert({
        where: { id: request.id },
        update: {},
        create: {
          ...request,
          status: RequestStatus.NEW,
          statusEvents: {
            create: { toStatus: RequestStatus.NEW },
          },
        },
      });
    }
  }, { maxWait: 30_000, timeout: 30_000 });

  console.log("Seeded 1 staff account, 4 providers, and 3 sample requests.");
}

main()
  .catch((error: unknown) => {
    console.error("Seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
