"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, CheckCircle2, Clock, LocateFixed, LogOut, MapPin, RefreshCw } from "lucide-react";
import { useDashboard } from "@/lib/context/DashboardContext";
import {
  CENTRE_COORDINATES,
  GEOFENCE_LOGOUT_GRACE_MS,
  GEOFENCE_RADIUS_METERS,
  calculateDistanceMeters,
  clearGeofenceOutState,
  formatDistanceMeters,
  getGeofenceOutStorageKey,
  isWithinGeofence,
} from "@/lib/utils/geofence";

type OutKind = "outside" | "denied" | "unavailable";

interface OutOfPremisesState {
  outSince: number;
  kind: OutKind;
  distanceMeters: number | null;
  latitude?: number | null;
  longitude?: number | null;
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function GeofenceSessionGuard() {
  const { role, systemRole, userId, isHydrated, systemSettings } = useDashboard();
  const isEnforced = isHydrated && role !== "admin" && systemRole !== "admin" && systemSettings.requireGpsForCheckIn;

  const targetLat = Number(systemSettings.geofenceLatitude || CENTRE_COORDINATES.latitude);
  const targetLon = Number(systemSettings.geofenceLongitude || CENTRE_COORDINATES.longitude);
  const radiusMeters = Math.max(1, Number(systemSettings.geofenceRadiusMeters || GEOFENCE_RADIUS_METERS));

  const [outState, setOutState] = useState<OutOfPremisesState | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [modalDismissed, setModalDismissed] = useState(false);
  const [rechecking, setRechecking] = useState(false);
  const [verifiedToast, setVerifiedToast] = useState(false);

  const loggingOutRef = useRef(false);
  const consecutiveFailuresRef = useRef(0);
  const outStateRef = useRef<OutOfPremisesState | null>(null);
  outStateRef.current = outState;

  const performAutoLogout = useCallback(
    async (
      distanceMeters: number | null,
      coords?: { latitude?: number | null; longitude?: number | null; outSinceMs?: number | null }
    ) => {
      if (loggingOutRef.current) return;
      loggingOutRef.current = true;
      const effectiveOutSince = coords?.outSinceMs ?? outStateRef.current?.outSince ?? null;
      const checkoutTimestampMs =
        effectiveOutSince && effectiveOutSince > 0
          ? Math.min(Date.now(), effectiveOutSince + GEOFENCE_LOGOUT_GRACE_MS)
          : Date.now();
      clearGeofenceOutState(userId);
      try {
        await Promise.race([
          fetch("/api/auth/logout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            keepalive: true,
            body: JSON.stringify({
              reason: "geofence_timeout",
              distanceMeters,
              radiusMeters,
              ...(effectiveOutSince ? { outSinceMs: effectiveOutSince } : {}),
              checkoutTimestampMs,
              ...(coords?.latitude != null && coords?.longitude != null
                ? { latitude: coords.latitude, longitude: coords.longitude }
                : {}),
            }),
          }),
          new Promise((resolve) => setTimeout(resolve, 10000)),
        ]);
      } catch {
        // Redirect even if network fails
      }
      window.location.href = "/login?reason=geofence_timeout";
    },
    [radiusMeters, userId]
  );

  const readStoredOutSince = useCallback((): number | null => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(getGeofenceOutStorageKey(userId));
      if (!raw) return null;
      const parsed = Number(raw);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    } catch {
      return null;
    }
  }, [userId]);

  const writeStoredOutSince = useCallback(
    (ts: number) => {
      if (typeof window === "undefined") return;
      try {
        window.localStorage.setItem(getGeofenceOutStorageKey(userId), String(ts));
      } catch {
        // Ignore storage errors
      }
    },
    [userId]
  );

  const markOutside = useCallback(
    (
      kind: OutKind,
      distanceMeters: number | null,
      coords?: { latitude?: number | null; longitude?: number | null }
    ) => {
      const existingOutSince = outStateRef.current?.outSince ?? readStoredOutSince();
      const outSince = existingOutSince ?? Date.now();
      if (!existingOutSince) {
        writeStoredOutSince(outSince);
        setModalDismissed(false);
      } else if (!outStateRef.current) {
        setModalDismissed(false);
      }

      const elapsed = Date.now() - outSince;
      if (elapsed >= GEOFENCE_LOGOUT_GRACE_MS) {
        void performAutoLogout(distanceMeters, { ...coords, outSinceMs: outSince });
        return;
      }

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("valibhoy:geofence-coords", {
            detail: {
              latitude: coords?.latitude ?? null,
              longitude: coords?.longitude ?? null,
              outOfPremises: true,
              outSinceMs: outSince,
            },
          })
        );
      }

      setOutState({
        outSince,
        kind,
        distanceMeters,
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
      });
      setNowMs(Date.now());
    },
    [performAutoLogout, readStoredOutSince, writeStoredOutSince]
  );

  const markInside = useCallback(() => {
    consecutiveFailuresRef.current = 0;
    const wasOut = outStateRef.current !== null || readStoredOutSince() !== null;
    clearGeofenceOutState(userId);
    if (outStateRef.current !== null) {
      setOutState(null);
      setModalDismissed(false);
    }
    if (wasOut) {
      setVerifiedToast(true);
    }
  }, [readStoredOutSince, userId]);

  const evaluateCoords = useCallback(
    (lat: number, lon: number) => {
      consecutiveFailuresRef.current = 0;
      const dist = calculateDistanceMeters(lat, lon, targetLat, targetLon);
      if (isWithinGeofence(dist, radiusMeters)) {
        markInside();
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("valibhoy:geofence-coords", {
              detail: {
                latitude: lat,
                longitude: lon,
                outOfPremises: false,
                outSinceMs: null,
              },
            })
          );
        }
      } else {
        markOutside("outside", dist, { latitude: lat, longitude: lon });
      }
    },
    [markInside, markOutside, radiusMeters, targetLat, targetLon]
  );

  const checkLocationOnce = useCallback(
    (manual = false) => {
      if (!isEnforced || typeof window === "undefined") return;
      if (!("geolocation" in navigator)) {
        markOutside("unavailable", null);
        return;
      }
      if (manual) setRechecking(true);

      const finish = () => {
        if (manual) setRechecking(false);
      };

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          evaluateCoords(pos.coords.latitude, pos.coords.longitude);
          finish();
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            markOutside("denied", null);
            finish();
            return;
          }
          // Fallback once with lower-accuracy network/Wi-Fi fix for indoor signals
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              evaluateCoords(pos.coords.latitude, pos.coords.longitude);
              finish();
            },
            () => {
              consecutiveFailuresRef.current += 1;
              if (consecutiveFailuresRef.current >= 2 || manual) {
                markOutside("unavailable", null);
              }
              finish();
            },
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 30000 }
          );
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
      );
    },
    [evaluateCoords, isEnforced, markOutside]
  );

  // Restore stored countdown state & monitor GPS continuously while enforced
  useEffect(() => {
    // Wait for bootstrap hydration so initial unhydrated state never wipes an active 15-min timer
    if (!isHydrated) {
      return;
    }

    if (!isEnforced) {
      setOutState(null);
      setModalDismissed(false);
      clearGeofenceOutState(userId);
      return;
    }

    const stored = readStoredOutSince();
    if (stored) {
      if (Date.now() - stored >= GEOFENCE_LOGOUT_GRACE_MS) {
        void performAutoLogout(null, { outSinceMs: stored });
        return;
      }
      setOutState({ outSince: stored, kind: "outside", distanceMeters: null });
    }

    checkLocationOnce(false);

    let watchId: number | null = null;
    if (typeof window !== "undefined" && "geolocation" in navigator) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          evaluateCoords(pos.coords.latitude, pos.coords.longitude);
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            markOutside("denied", null);
          }
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 15000 }
      );
    }

    const pollInterval = window.setInterval(() => {
      checkLocationOnce(false);
    }, 30000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        setNowMs(Date.now());
        const storedNow = readStoredOutSince();
        if (storedNow && Date.now() - storedNow >= GEOFENCE_LOGOUT_GRACE_MS) {
          void performAutoLogout(outStateRef.current?.distanceMeters ?? null, {
            latitude: outStateRef.current?.latitude,
            longitude: outStateRef.current?.longitude,
            outSinceMs: storedNow,
          });
          return;
        }
        checkLocationOnce(false);
      }
    };

    const handleForceCheck = () => {
      checkLocationOnce(false);
    };

    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("focus", handleVisibilityOrFocus);
    window.addEventListener("valibhoy:request-geofence-check", handleForceCheck);

    return () => {
      if (watchId !== null && "geolocation" in navigator) {
        navigator.geolocation.clearWatch(watchId);
      }
      window.clearInterval(pollInterval);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      window.removeEventListener("valibhoy:request-geofence-check", handleForceCheck);
    };
  }, [
    checkLocationOnce,
    evaluateCoords,
    isEnforced,
    isHydrated,
    markOutside,
    performAutoLogout,
    readStoredOutSince,
    userId,
  ]);

  // 1-second live countdown tick while out of premises
  useEffect(() => {
    if (!isEnforced || !outState) return;
    const tick = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (now - outState.outSince >= GEOFENCE_LOGOUT_GRACE_MS) {
        void performAutoLogout(outState.distanceMeters, {
          latitude: outState.latitude,
          longitude: outState.longitude,
        });
      }
    }, 1000);
    return () => window.clearInterval(tick);
  }, [isEnforced, outState, performAutoLogout]);

  // Auto-dismiss green confirmation toast
  useEffect(() => {
    if (!verifiedToast) return;
    const timer = window.setTimeout(() => setVerifiedToast(false), 4500);
    return () => window.clearTimeout(timer);
  }, [verifiedToast]);

  if (!isEnforced) return null;

  const remainingMs = outState
    ? Math.max(0, GEOFENCE_LOGOUT_GRACE_MS - (nowMs - outState.outSince))
    : 0;
  const countdownText = formatCountdown(remainingMs);

  const locationSummary =
    outState?.kind === "denied"
      ? "Location permission is turned off or denied."
      : outState?.kind === "unavailable"
        ? "GPS location signal is currently unavailable."
        : outState?.distanceMeters !== null && outState?.distanceMeters !== undefined
          ? `You are ${formatDistanceMeters(outState.distanceMeters)} away from the community centre (allowed limit: ${radiusMeters} m).`
          : `You appear to be outside the community centre premises (allowed limit: ${radiusMeters} m).`;

  return (
    <>
      {/* Green confirmation pill when back inside premises */}
      {verifiedToast && !outState && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed top-[64px] right-3 sm:right-5 z-40 max-w-sm bg-[#ECFDF5] border border-[#BBF7D0] text-[#15803D] rounded-2xl shadow-lg px-3.5 py-2.5 flex items-center gap-2.5 animate-fade-up"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="text-[12.5px] font-bold">
            Location verified — back inside premises.
          </span>
        </div>
      )}

      {/* Persistent warning bar when outside premises */}
      {outState && (
        <div
          role="alert"
          aria-live="assertive"
          className="no-print sticky top-[58px] z-30 w-full bg-[#B91C1C] text-white border-b-2 border-[#FCA5A5] shadow-md px-3 py-2.5 sm:px-5"
        >
          <div className="max-w-[1160px] mx-auto flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4 text-[#FEF08A]" />
              </div>
              <div className="min-w-0">
                <div className="text-[12.5px] sm:text-[13px] font-extrabold text-[#FEF08A] leading-tight">
                  Out of Location Premises · Auto-logout in{" "}
                  <span className="font-mono text-white underline">{countdownText}</span>
                </div>
                <div className="text-[11.5px] text-white/95 truncate sm:whitespace-normal">
                  {locationSummary} Get back to location immediately.
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={rechecking}
                onClick={() => checkLocationOnce(true)}
                className="px-3 py-1.5 rounded-lg bg-white text-[#991B1B] text-[12px] font-extrabold inline-flex items-center gap-1.5 shadow-xs hover:bg-[#FEF2F2] cursor-pointer disabled:opacity-70"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${rechecking ? "animate-spin" : ""}`} />
                <span>{rechecking ? "Checking..." : "Re-check GPS"}</span>
              </button>
              {modalDismissed && (
                <button
                  type="button"
                  onClick={() => setModalDismissed(false)}
                  className="px-2.5 py-1.5 rounded-lg bg-white/15 text-white text-[12px] font-bold hover:bg-white/25 cursor-pointer"
                >
                  Details
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* High-visibility Alert Modal on first out-of-premises detection */}
      {outState &&
        !modalDismissed &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="geofence-alert-title"
            className="no-print fixed inset-0 z-50 bg-[#041535]/65 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div className="bg-white rounded-2xl border-2 border-[#FCA5A5] max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 animate-fade-up">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] flex items-center justify-center shrink-0">
                  <MapPin className="w-6 h-6" />
                </div>
                <div>
                  <h2
                    id="geofence-alert-title"
                    className="text-[17px] font-extrabold text-[#991B1B] leading-tight"
                  >
                    Out of Location Premises Alert
                  </h2>
                  <p className="text-[12.5px] font-semibold text-[#5B6474] mt-0.5">
                    Manager Location Enforcement Active
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3.5 space-y-2">
                <p className="text-[13px] font-semibold text-[#7F1D1D] leading-relaxed">
                  {locationSummary}
                </p>
                <p className="text-[13px] font-bold text-[#991B1B] leading-relaxed">
                  Please get back to the community centre location, otherwise you will be
                  automatically logged out in:
                </p>
                <div className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-white border border-[#FECACA] text-[#DC2626]">
                  <Clock className="w-5 h-5" />
                  <span className="text-[24px] font-black font-mono tracking-wider">
                    {countdownText}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={rechecking}
                  onClick={() => checkLocationOnce(true)}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0B2A5B] text-white text-[13px] font-bold inline-flex items-center justify-center gap-2 hover:bg-[#071D44] cursor-pointer disabled:opacity-70"
                >
                  <LocateFixed className={`w-4 h-4 text-[#E2B544] ${rechecking ? "animate-spin" : ""}`} />
                  <span>{rechecking ? "Checking GPS..." : "I Am Back — Verify GPS"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModalDismissed(true)}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#EFE4CC] bg-[#FAF7F2] text-[#14213D] text-[13px] font-bold hover:bg-[#F3EFE6] cursor-pointer"
                >
                  Minimize Alert
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  void performAutoLogout(outState.distanceMeters, {
                    latitude: outState.latitude,
                    longitude: outState.longitude,
                  })
                }
                className="w-full py-1.5 text-[12px] font-semibold text-[#5B6474] hover:text-[#991B1B] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log out now</span>
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
