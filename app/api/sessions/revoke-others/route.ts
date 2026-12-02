import { proxyBackendJson } from "@/lib/api/backend";

export async function POST() {
  return proxyBackendJson("/api/sessions/revoke-others", { method: "POST" });
}
