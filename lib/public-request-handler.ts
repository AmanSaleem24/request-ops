import {
  publicRequestSchema,
  type PublicRequestData,
} from "./request-validation.ts";
import { readJsonBody } from "./request-security.ts";

type ErrorCode =
  | "UNSUPPORTED_MEDIA_TYPE"
  | "INVALID_JSON"
  | "BODY_TOO_LARGE"
  | "VALIDATION_ERROR"
  | "SAVE_FAILED";
type SaveRequest = (data: PublicRequestData) => Promise<string>;

function errorResponse(
  status: number,
  code: ErrorCode,
  message: string,
  fields?: Record<string, string>,
): Response {
  return Response.json(
    { error: { code, message, ...(fields ? { fields } : {}) } },
    { status },
  );
}

export async function handlePublicRequest(
  request: Request,
  save: SaveRequest,
): Promise<Response> {
  const contentType = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (contentType !== "application/json") {
    return errorResponse(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Send the request as JSON.",
    );
  }

  const body = await readJsonBody(request, 16_384);
  if (!body.ok && body.code === "BODY_TOO_LARGE") {
    return errorResponse(413, "BODY_TOO_LARGE", "Request body is too large.");
  }
  if (!body.ok) {
    return errorResponse(
      400,
      "INVALID_JSON",
      "The request body must be valid JSON.",
    );
  }

  const parsed = publicRequestSchema.safeParse(body.value);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (typeof field === "string" && !(field in fields))
        fields[field] = issue.message;
    }
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Check the request details and try again.",
      fields,
    );
  }

  try {
    const requestId = await save(parsed.data);
    return Response.json({ requestId }, { status: 201 });
  } catch {
    console.error("Public request submission failed");
    return errorResponse(
      500,
      "SAVE_FAILED",
      "We could not save your request. Please try again.",
    );
  }
}
