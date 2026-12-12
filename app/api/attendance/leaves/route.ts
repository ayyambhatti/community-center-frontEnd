import { proxyBackendJson } from "@/lib/api/backend";

export async function GET() {
  return proxyBackendJson("/api/attendance/leaves");
}

export async function POST(request: Request) {
  const body = await request.json();
  return proxyBackendJson("/api/attendance/leaves", {
    method: "POST",
    body,
  });
}
