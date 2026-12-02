import { NextResponse } from "next/server";
import { backendFetch, getSessionPayload, isBackendConfigured } from "@/lib/api/backend";

export async function POST(request: Request) {
  const session = await getSessionPayload();
  if (!session) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }
  if ((session.role || "").toLowerCase() !== "admin") {
    return NextResponse.json(
      { success: false, message: "Only Admin can clear test data." },
      { status: 403 }
    );
  }
  if (!isBackendConfigured() || !session.token) {
    return NextResponse.json({
      success: true,
      backendSynced: false,
      totalDeleted: 0,
      message: "Local session cleared (no backend connected).",
    });
  }

  let body: Record<string, unknown> = {};
  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === "object") {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    // Pass empty body to let backend validate confirmation
  }

  const result = await backendFetch("/api/settings/reset-test-data", {
    method: "POST",
    token: session.token,
    body,
  });
  return NextResponse.json(result.data, { status: result.status });
}
