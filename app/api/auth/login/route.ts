import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  backendFetch,
  extractClientRequestMeta,
  isBackendConfigured,
} from "@/lib/api/backend";
import { SESSION_COOKIE_NAME, signSessionCookie } from "@/lib/api/session";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      userId,
      password,
      keepMeSignedIn,
      gpsGranted,
      latitude,
      longitude,
      deviceId,
      deviceLabel,
    } = body;
    const trimmedId = String(userId || "").trim().toLowerCase();
    const { clientIp, userAgent } = extractClientRequestMeta(request);

    if (!trimmedId || !password) {
      return NextResponse.json(
        { success: false, message: "User ID and password are required." },
        { status: 400 }
      );
    }

    if (!isBackendConfigured()) {
      return NextResponse.json(
        { success: false, message: "Authentication service is not configured." },
        { status: 503 }
      );
    }

    const result = await backendFetch<{
      success?: boolean;
      requiresLocation?: boolean;
      token?: string;
      sessionId?: string;
      role?: string;
      code?: string;
      message?: string;
      user?: { userId: string; name: string; role: string };
    }>("/api/auth/login", {
      method: "POST",
      body: {
        userId: trimmedId,
        password,
        keepMeSignedIn,
        ...(gpsGranted !== undefined ? { gpsGranted, latitude, longitude } : {}),
        ...(deviceId ? { deviceId } : {}),
        ...(deviceLabel ? { deviceLabel } : {}),
        ...(clientIp ? { clientIp } : {}),
        ...(userAgent ? { userAgent } : {}),
      },
    });

    if (result.data?.requiresLocation) {
      return NextResponse.json(
        {
          success: false,
          requiresLocation: true,
          code: result.data.code || "LOCATION_REQUIRED",
          message:
            result.data.message ||
            "Location permission is required to sign in as Manager or Staff.",
        },
        { status: 200 }
      );
    }

    if (!result.ok || !result.data.success || !result.data.token) {
      return NextResponse.json(
        {
          success: false,
          code: result.data.code,
          message: result.data.message || "User ID or password is incorrect.",
        },
        { status: result.status || 401 }
      );
    }

    const backendToken = result.data.token;
    const sessionRole = (result.data.role || result.data.user?.role || "manager").toLowerCase();
    const sessionName = result.data.user?.name || trimmedId;

    const cookieStore = await cookies();
    const signedCookie = signSessionCookie({
      token: backendToken,
      ...(result.data.sessionId ? { sessionId: result.data.sessionId } : {}),
      userId: trimmedId,
      name: sessionName,
      role: sessionRole,
      authenticatedAt: new Date().toISOString(),
    });

    const isHttps =
      request.url.startsWith("https://") ||
      request.headers.get("x-forwarded-proto") === "https";

    cookieStore.set({
      name: SESSION_COOKIE_NAME,
      value: signedCookie,
      httpOnly: true,
      secure: isHttps,
      sameSite: "lax",
      path: "/",
      maxAge: keepMeSignedIn ? 30 * 24 * 60 * 60 : 7 * 24 * 60 * 60,
    });

    return NextResponse.json({
      success: true,
      role: sessionRole,
      name: sessionName,
      message: "Login successful",
    });
  } catch (error) {
    console.error("Auth login route error:", error);
    return NextResponse.json(
      { success: false, message: "An unexpected error occurred. Please try again." },
      { status: 500 }
    );
  }
}
