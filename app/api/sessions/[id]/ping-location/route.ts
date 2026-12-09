import { proxyBackendJson } from "@/lib/api/backend";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return proxyBackendJson(`/api/sessions/${encodeURIComponent(id)}/ping-location`, {
    method: "POST",
  });
}
