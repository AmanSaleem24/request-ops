import { createPublicRequest } from "@/lib/create-public-request";
import { handlePublicRequest } from "@/lib/public-request-handler";

export async function POST(request: Request): Promise<Response> {
  return handlePublicRequest(request, async (data) => {
    const { prisma } = await import("@/lib/prisma");
    return createPublicRequest(data, prisma);
  });
}
