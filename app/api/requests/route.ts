import { createPublicRequest } from "@/lib/create-public-request";
import { handlePublicRequest } from "@/lib/public-request-handler";
import { checkPublicRateLimit } from "@/lib/public-rate-limit";

export async function POST(request: Request): Promise<Response> {
  return handlePublicRequest(request, async (data) => {
    const { prisma } = await import("@/lib/prisma");
    return createPublicRequest(data, prisma);
  }, async (request) => {
    const { consumeRateLimit } = await import("@/lib/consume-rate-limit");
    return checkPublicRateLimit(request, consumeRateLimit);
  });
}
