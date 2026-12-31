export function isSameOriginMutation(request: Request): boolean {
  const source = request.headers.get("origin") ?? request.headers.get("referer");
  if (!source || source === "null") return false;
  try {
    return new URL(source).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export type JsonBodyResult =
  | { ok: true; value: unknown }
  | { ok: false; code: "INVALID_JSON" | "BODY_TOO_LARGE" };

export async function readJsonBody(request: Request, maxBytes: number): Promise<JsonBodyResult> {
  const declared = request.headers.get("content-length");
  if (declared && Number(declared) > maxBytes) return { ok: false, code: "BODY_TOO_LARGE" };

  const reader = request.body?.getReader();
  if (!reader) return { ok: false, code: "INVALID_JSON" };
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return { ok: false, code: "BODY_TOO_LARGE" };
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, code: "INVALID_JSON" };
  } finally {
    reader.releaseLock();
  }
}
