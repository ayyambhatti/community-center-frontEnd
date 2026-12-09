"use client";

const DEVICE_ID_STORAGE_KEY = "valibhoy_device_id_v1";

export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "DEV-SERVER";
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.trim()) return existing.trim();

    const randomHex =
      typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function"
        ? Array.from(crypto.getRandomValues(new Uint8Array(4)))
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("")
            .toUpperCase()
        : Math.random().toString(36).slice(2, 10).toUpperCase();
    const created = `DEV-${randomHex}`;
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return "DEV-BROWSER";
  }
}

export function getBrowserDeviceLabel(): string {
  if (typeof navigator === "undefined") return "Web Browser";
  const ua = navigator.userAgent || "";

  let device = "Desktop";
  if (/iPhone/i.test(ua)) device = "iPhone";
  else if (/iPad/i.test(ua)) device = "iPad";
  else if (/Android/i.test(ua)) device = "Android";
  else if (/Macintosh|Mac OS X/i.test(ua)) device = "Mac";
  else if (/Windows/i.test(ua)) device = "Windows PC";
  else if (/Linux/i.test(ua)) device = "Linux PC";

  let browser = "Browser";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = "Opera";
  else if (/CriOS/i.test(ua) || (/Chrome/i.test(ua) && !/Edg\//i.test(ua))) browser = "Chrome";
  else if (/FxiOS|Firefox/i.test(ua)) browser = "Firefox";
  else if (/Safari/i.test(ua)) browser = "Safari";

  return `${device} · ${browser}`;
}

export async function tryGetGrantedCoordinates(
  allowPrompt = false
): Promise<{
  latitude: number;
  longitude: number;
} | null> {
  if (typeof window === "undefined" || !("geolocation" in navigator)) return null;
  try {
    if ("permissions" in navigator && typeof navigator.permissions.query === "function") {
      const perm = await navigator.permissions.query({ name: "geolocation" as PermissionName });
      if (perm.state === "denied") {
        return null;
      }
      if (!allowPrompt && perm.state !== "granted") {
        return null;
      }
    } else if (!allowPrompt) {
      return null;
    }
  } catch {
    if (!allowPrompt) return null;
  }

  const readOnce = (highAccuracy: boolean, timeoutMs: number) =>
    new Promise<{ latitude: number; longitude: number } | null>((resolve) => {
      const timer = window.setTimeout(() => resolve(null), timeoutMs + 200);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          window.clearTimeout(timer);
          resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        },
        () => {
          window.clearTimeout(timer);
          resolve(null);
        },
        { enableHighAccuracy: highAccuracy, timeout: timeoutMs, maximumAge: 15000 }
      );
    });

  const fast = await readOnce(true, 4500);
  if (fast) return fast;
  return readOnce(false, 4000);
}
