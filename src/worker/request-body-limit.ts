import { routePathOf } from "./route-path";

export const LOGIN_BODY_LIMIT_BYTES = 16 * 1024;
export const OTHER_BODY_LIMIT_BYTES = 1024 * 1024;

const tooLargeResponse = () => new Response(JSON.stringify({ error: "payload_too_large" }), { status: 413, headers: { "content-type": "application/json" } });

export async function requestBodySizeRejection(request: Request): Promise<Response | null> {
  if (request.body === null) return null;
  const limit = routePathOf(request) === "/api/auth/login" ? LOGIN_BODY_LIMIT_BYTES : OTHER_BODY_LIMIT_BYTES;
  const declared = request.headers.get("content-length");
  if (declared !== null && Number(declared) > limit) return tooLargeResponse();
  const reader = request.clone().body?.getReader();
  if (!reader) return null;
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return null;
    total += value.byteLength;
    if (total > limit) {
      void reader.cancel().catch(() => undefined);
      return tooLargeResponse();
    }
  }
}
