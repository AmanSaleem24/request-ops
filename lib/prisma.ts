import "server-only";
import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { postgresStream } from "@/lib/pg-stream";

const appDatabaseUrl = process.env.APP_DATABASE_URL;
if (!appDatabaseUrl) {
  throw new Error("APP_DATABASE_URL is required for the restricted application database role");
}

const adapter = new PrismaPg({
  connectionString: appDatabaseUrl,
  stream: postgresStream(appDatabaseUrl),
});

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  databaseUrl?: string;
};

export const prisma =
  globalForPrisma.databaseUrl === appDatabaseUrl && globalForPrisma.prisma
    ? globalForPrisma.prisma
    : new PrismaClient({ adapter });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.databaseUrl = appDatabaseUrl;
}
