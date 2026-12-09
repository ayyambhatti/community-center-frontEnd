import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { backendFetch, getSessionPayload, isBackendConfigured } from "@/lib/api/backend";

export async function POST(request: Request) {
  const url = new URL(request.url);
  const clearOnly = url.searchParams.get("clearOnly") === "1";
  const session = await getSessionPayload();
  let body: Record<string, unknown> | undefined;
  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === "object") {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    // Empty body is valid for normal logout
  }

  if (!clearOnly && isBackendConfigured() && session?.token) {
    try {
      await backendFetch("/api/auth/logout", {
        method: "POST",
        token: session.token,
        ...(body ? { body } : {}),
      });
    } catch {
      // Always clear local session cookie even if backend audit log call fails
    }
  }

  const cookieStore = await cookies();
  cookieStore.delete("valibhoy_session");
  return NextResponse.json({ success: true, message: "Logged out successfully" });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const reason = url.searchParams.get("reason");
  const session = await getSessionPayload();
  if (isBackendConfigured() && session?.token) {
    try {
      await backendFetch("/api/auth/logout", {
        method: "POST",
        token: session.token,
        body: { reason: reason || "session_revoked" },
      });
    } catch {
      // Clear local cookie even if backend call fails
    }
  }
  const cookieStore = await cookies();
  cookieStore.delete("valibhoy_session");
  const loginUrl = new URL(
    reason ? `/login?reason=${encodeURIComponent(reason)}` : "/login",
    request.url
  );
  return NextResponse.redirect(loginUrl);
}
