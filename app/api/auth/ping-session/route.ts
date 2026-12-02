import { extractClientRequestMeta, proxyBackendJson } from "@/lib/api/backend";

export async function POST(request: Request) {
  let body: Record<string, unknown> = {};
  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === "object") {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    // Optional metadata body
  }
  const { clientIp } = extractClientRequestMeta(request);
  return proxyBackendJson("/api/auth/ping-session", {
    method: "POST",
    body: {
      ...body,
      ...(clientIp ? { clientIp } : {}),
    },
  });
}
