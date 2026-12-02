import crypto from "crypto";

export const SESSION_COOKIE_NAME = "valibhoy_session";

export interface SessionCookiePayload {
  token?: string;
  sessionId?: string;
  userId: string;
  name?: string;
  role: string;
  authenticatedAt?: string;
}

const LOCAL_DEV_FALLBACK_SECRET = "valibhoy-local-dev-session-secret-only";

function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim() || process.env.JWT_SECRET?.trim();
  if (envSecret) return envSecret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET or JWT_SECRET environment variable must be set in production.");
  }
  return LOCAL_DEV_FALLBACK_SECRET;
}

export function signSessionCookie(payload: SessionCookiePayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionCookie(rawValue?: string | null): SessionCookiePayload | null {
  if (!rawValue || typeof rawValue !== "string") return null;
  const dotIdx = rawValue.indexOf(".");
  if (dotIdx <= 0) return null;

  const encoded = rawValue.slice(0, dotIdx);
  const sig = rawValue.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  let secret: string;
  try {
    secret = getSessionSecret();
  } catch (error) {
    // Without a secret no cookie can be trusted. Treat the visitor as signed out
    // so the login page still renders.
    console.error(error);
    return null;
  }

  const expectedSig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = Buffer.from(encoded, "base64url").toString("utf8");
    const parsed = JSON.parse(decoded) as SessionCookiePayload;
    return parsed?.userId ? parsed : null;
  } catch {
    return null;
  }
}
