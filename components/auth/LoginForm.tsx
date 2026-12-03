"use client";

import React, { useState, useRef, useEffect, useId } from "react";
import { createPortal } from "react-dom";
import { User, Lock, Eye, EyeOff, ArrowRight, ShieldCheck, MapPin } from "lucide-react";
import AppLoading from "@/components/common/AppLoading";
import { clearGeofenceOutState } from "@/lib/utils/geofence";
import {
  getBrowserDeviceLabel,
  getOrCreateDeviceId,
  tryGetGrantedCoordinates,
} from "@/lib/utils/device";

interface LoginFormProps {
  className?: string;
}

export default function LoginForm({ className = "" }: LoginFormProps) {
  const formUid = useId();
  const userIdFieldId = `${formUid}-userId`;
  const passwordFieldId = `${formUid}-password`;
  const userIdInputRef = useRef<HTMLInputElement>(null);

  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [keepMeSignedIn, setKeepMeSignedIn] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [locationRequiredPrompt, setLocationRequiredPrompt] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<"none" | "forgot" | "register">("none");
  const [forgotUserId, setForgotUserId] = useState("");
  const [forgotNote, setForgotNote] = useState("");
  const [regName, setRegName] = useState("");
  const [regUserId, setRegUserId] = useState("");
  const [regRole, setRegRole] = useState<"Manager" | "Accountant" | "Staff">("Staff");
  const [regPassword, setRegPassword] = useState("");
  const [modalBusy, setModalBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ userId?: string; password?: string }>({});

  useEffect(() => {
    if (typeof window !== "undefined") {
      if (window.innerWidth >= 1024) {
        userIdInputRef.current?.focus();
      }
      const params = new URLSearchParams(window.location.search);
      const reason = params.get("reason");
      if (reason === "geofence_timeout") {
        setAuthError(
          "You were automatically logged out because you remained outside the community centre premises for 15 minutes. Return to the location to sign in again."
        );
      } else if (reason === "session_revoked") {
        setAuthError("Your session was signed out by Admin. Please sign in again.");
      }
    }
  }, []);

  const validate = () => {
    const nextErrors: { userId?: string; password?: string } = {};
    if (!userId.trim()) {
      nextErrors.userId = "Please enter your user ID";
    }
    if (!password) {
      nextErrors.password = "Please enter your password";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const requestBrowserLocation = (): Promise<
    { ok: true; latitude: number; longitude: number } | { ok: false; message: string }
  > => {
    return new Promise((resolve) => {
      if (typeof window === "undefined" || !("geolocation" in navigator)) {
        resolve({
          ok: false,
          message:
            "GPS location is unavailable on this device. Manager login requires location permission.",
        });
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            ok: true,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            resolve({
              ok: false,
              message:
                "Location permission is required for Manager login. Please allow Location access in your browser/app settings and tap 'Verify Location & Sign In'.",
            });
            return;
          }
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              resolve({
                ok: true,
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
              });
            },
            () => {
              resolve({
                ok: false,
                message:
                  "Unable to verify your GPS location. Please enable Location Services and try again.",
              });
            },
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 30000 }
          );
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
      );
    });
  };

  const completeLoginWithLocation = async () => {
    setAuthError(null);
    setIsLoading(true);
    const loc = await requestBrowserLocation();
    if (!loc.ok) {
      setIsLoading(false);
      setLocationRequiredPrompt(true);
      setAuthError(loc.message);
      return;
    }

    try {
      const deviceId = getOrCreateDeviceId();
      const deviceLabel = getBrowserDeviceLabel();
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: userId.trim(),
          password,
          keepMeSignedIn,
          gpsGranted: true,
          latitude: loc.latitude,
          longitude: loc.longitude,
          deviceId,
          deviceLabel,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        setAuthError(data.message || "Unable to complete login.");
        if (data.code === "OUTSIDE_GEOFENCE") {
          setLocationRequiredPrompt(true);
        }
        setIsLoading(false);
        return;
      }
      clearGeofenceOutState();
      setLocationRequiredPrompt(false);
      window.location.href = "/dashboard";
    } catch {
      setAuthError("Unable to reach server. Please try again.");
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthSuccess(null);

    if (!validate()) {
      return;
    }

    setIsLoading(true);
    setAuthError(null);
    setLocationRequiredPrompt(false);

    try {
      const deviceId = getOrCreateDeviceId();
      const deviceLabel = getBrowserDeviceLabel();
      const grantedCoords = await tryGetGrantedCoordinates();
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: userId.trim(),
          password,
          keepMeSignedIn,
          deviceId,
          deviceLabel,
          ...(grantedCoords
            ? {
                gpsGranted: true,
                latitude: grantedCoords.latitude,
                longitude: grantedCoords.longitude,
              }
            : {}),
        }),
      });

      const data = await response.json();

      if (data.requiresLocation) {
        await completeLoginWithLocation();
        return;
      }

      if (!response.ok || !data.success) {
        setAuthError(data.message || "User ID or password is incorrect.");
        setIsLoading(false);
        return;
      }

      clearGeofenceOutState();
      window.location.href = "/dashboard";
    } catch {
      setAuthError("Unable to reach server. Please try again.");
      setIsLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotUserId.trim()) {
      setModalError("Please enter your User ID.");
      return;
    }
    setModalBusy(true);
    setModalError(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: forgotUserId.trim(), note: forgotNote.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.message || "Failed to send request.");
      } else {
        setAuthSuccess(data.message || "Admin has been notified to reset your password.");
        setActiveModal("none");
        setForgotUserId("");
        setForgotNote("");
      }
    } catch {
      setModalError("Network error while contacting server.");
    } finally {
      setModalBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim() || !regUserId.trim() || regPassword.length < 6) {
      setModalError("Full name, User ID, and password (min 6 chars) are required.");
      return;
    }
    setModalBusy(true);
    setModalError(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: regName.trim(),
          userId: regUserId.trim().toLowerCase(),
          role: regRole,
          password: regPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.message || "Failed to submit login request.");
      } else {
        setAuthSuccess(
          data.message || "Account request submitted. You can sign in after Admin approves it."
        );
        setActiveModal("none");
        setRegName("");
        setRegUserId("");
        setRegPassword("");
      }
    } catch {
      setModalError("Network error while contacting server.");
    } finally {
      setModalBusy(false);
    }
  };

  useEffect(() => {
    if (activeModal === "none") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveModal("none");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeModal]);

  return (
    <>
      {isLoading && typeof document !== "undefined"
        ? createPortal(
            <div
              role="status"
              aria-live="polite"
              className="fixed inset-0 z-[1500] bg-[#FAF5EB]/90 backdrop-blur-xs flex items-center justify-center animate-fadeIn"
            >
              <AppLoading
                message="Signing in..."
                submessage="Valibhoy Community Centre"
                size="lg"
              />
            </div>,
            document.body
          )
        : null}

      <div
        style={{
          backgroundColor: "#FAF5EC",
          border: "1.5px solid rgba(226, 181, 68, 0.32)",
          borderRadius: "22px",
          boxShadow: "0 20px 50px -12px rgba(0, 0, 0, 0.12), 0 4px 16px rgba(226, 181, 68, 0.08)",
          width: "100%",
          maxWidth: "460px",
        }}
        className={`mx-auto p-4 sm:p-7 lg:p-9 animate-fade-up ${className}`}
        suppressHydrationWarning
      >
        <form onSubmit={handleSubmit} noValidate suppressHydrationWarning className="flex flex-col">
          {/* Header */}
          <div>
            <h2
              style={{
                color: "#061A3E",
                fontFamily: "var(--font-poppins), 'Poppins', sans-serif",
                letterSpacing: "-0.02em",
              }}
              className="text-[19px] sm:text-[25px] lg:text-[30px] font-extrabold leading-tight"
            >
              Welcome back
            </h2>
            <p
              style={{
                color: "#5B6B84",
                lineHeight: 1.35,
              }}
              className="text-[12px] sm:text-[13px] text-[#5B6B84] mt-0.5 sm:mt-1.5"
            >
              Sign in to continue to the Community Centre System.
            </p>
          </div>

          {/* Generic Auth Error Alert */}
          {authError && (
            <div
              role="alert"
              aria-live="assertive"
              style={{
                marginTop: "10px",
                padding: "9px 12px",
                borderRadius: "8px",
                backgroundColor: "#FEF2F2",
                border: "1px solid #FECACA",
                color: "#DC2626",
                fontSize: "12px",
                fontWeight: 500,
              }}
              className="space-y-2 animate-fadeIn"
            >
              <div className="flex items-start gap-2">
                <div className="w-2 h-2 rounded-full bg-red-600 shrink-0 mt-1.5" />
                <span>{authError}</span>
              </div>
              {locationRequiredPrompt && (
                <button
                  type="button"
                  onClick={() => void completeLoginWithLocation()}
                  disabled={isLoading}
                  className="w-full py-2 px-3 rounded-lg bg-[#0B2A5B] text-white text-[12px] font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#071D44] cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#E2B544]" />
                  <span>Verify Location &amp; Sign In</span>
                </button>
              )}
            </div>
          )}

          {/* Success / Approval Notice */}
          {authSuccess && (
            <div
              role="status"
              style={{
                marginTop: "10px",
                padding: "9px 12px",
                borderRadius: "8px",
                backgroundColor: "#ECFDF5",
                border: "1px solid #BBF7D0",
                color: "#15803D",
                fontSize: "12px",
                fontWeight: 500,
              }}
              className="flex items-center justify-between gap-2 animate-fadeIn"
            >
              <span>{authSuccess}</span>
              <button
                type="button"
                onClick={() => setAuthSuccess(null)}
                className="text-[#15803D] font-bold hover:underline text-[11px] cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* User ID Field */}
          <div className="mt-2.5 sm:mt-4 lg:mt-5">
            <label
              htmlFor={userIdFieldId}
              style={{ color: "#061A3E", fontSize: "12.5px", fontWeight: 700 }}
              className="block mb-1"
            >
              User ID
            </label>
            <div className="relative flex items-center" suppressHydrationWarning>
              <span className="absolute left-3.5 text-[#64748B] pointer-events-none flex items-center">
                <User className="w-[18px] h-[18px]" aria-hidden="true" strokeWidth={1.8} />
              </span>
              <input
                ref={userIdInputRef}
                id={userIdFieldId}
                name="userId"
                type="text"
                autoComplete="username"
                suppressHydrationWarning
                value={userId}
                onChange={(e) => {
                  setUserId(e.target.value);
                  if (errors.userId) {
                    setErrors((prev) => ({ ...prev, userId: undefined }));
                  }
                  if (authError) setAuthError(null);
                }}
                placeholder="Enter your user ID"
                aria-invalid={!!errors.userId}
                style={{
                  borderRadius: "10px",
                  border: errors.userId ? "1.5px solid #DC2626" : "1.5px solid #D6C5A2",
                  backgroundColor: "#FFFFFF",
                  paddingLeft: "42px",
                  paddingRight: "16px",
                  fontSize: "13.5px",
                  color: "#061A3E",
                  width: "100%",
                  transition: "all 0.15s ease",
                }}
                className="h-10 sm:h-11 lg:h-12 focus:outline-none focus:ring-2 focus:ring-[#E2B544] focus:border-transparent placeholder:text-[#94A3B8]"
              />
            </div>
            {errors.userId && (
              <p className="mt-1 text-[11.5px] text-red-600 font-medium">
                {errors.userId}
              </p>
            )}
          </div>

          {/* Password Field */}
          <div className="mt-2 sm:mt-3 lg:mt-4">
            <label
              htmlFor={passwordFieldId}
              style={{ color: "#061A3E", fontSize: "12.5px", fontWeight: 700 }}
              className="block mb-1"
            >
              Password
            </label>
            <div className="relative flex items-center" suppressHydrationWarning>
              <span className="absolute left-3.5 text-[#64748B] pointer-events-none flex items-center">
                <Lock className="w-[18px] h-[18px]" aria-hidden="true" strokeWidth={1.8} />
              </span>
              <input
                id={passwordFieldId}
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                suppressHydrationWarning
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) {
                    setErrors((prev) => ({ ...prev, password: undefined }));
                  }
                  if (authError) setAuthError(null);
                }}
                placeholder="Enter your password"
                aria-invalid={!!errors.password}
                style={{
                  borderRadius: "10px",
                  border: errors.password ? "1.5px solid #DC2626" : "1.5px solid #D6C5A2",
                  backgroundColor: "#FFFFFF",
                  paddingLeft: "42px",
                  paddingRight: "44px",
                  fontSize: "13.5px",
                  color: "#061A3E",
                  width: "100%",
                  transition: "all 0.15s ease",
                }}
                className="h-10 sm:h-11 lg:h-12 focus:outline-none focus:ring-2 focus:ring-[#E2B544] focus:border-transparent placeholder:text-[#94A3B8]"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                style={{ width: "36px", height: "36px" }}
                className="absolute right-2 flex items-center justify-center text-[#64748B] hover:text-[#061A3E] rounded transition-colors cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-[18px] h-[18px]" aria-hidden="true" strokeWidth={1.8} />
                ) : (
                  <Eye className="w-[18px] h-[18px]" aria-hidden="true" strokeWidth={1.8} />
                )}
              </button>
            </div>
            {errors.password && (
              <p className="mt-1 text-[11.5px] text-red-600 font-medium">
                {errors.password}
              </p>
            )}
          </div>

          {/* Row: Checkbox "Remember Me" & link "Forgot password?" */}
          <div className="flex items-center justify-between select-none mt-2.5 sm:mt-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <div
                onClick={() => setKeepMeSignedIn(!keepMeSignedIn)}
                style={{
                  width: "17px",
                  height: "17px",
                  borderRadius: "4px",
                  backgroundColor: keepMeSignedIn ? "#061A3E" : "#FFFFFF",
                  border: keepMeSignedIn ? "1.5px solid #061A3E" : "1.5px solid #CBD5E1",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
              >
                {keepMeSignedIn && (
                  <svg width="10" height="8" viewBox="0 0 11 9" fill="none">
                    <path
                      d="M1.5 4.5L4 7L9.5 1.5"
                      stroke="white"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </div>
              <span
                style={{ color: "#061A3E", fontSize: "12.5px", fontWeight: 600 }}
                className="whitespace-nowrap"
              >
                Remember Me
              </span>
            </label>

            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setForgotUserId(userId);
                setActiveModal("forgot");
              }}
              style={{ color: "#2563EB", fontSize: "12px", fontWeight: 500 }}
              className="tap hover:underline transition-colors cursor-pointer whitespace-nowrap"
            >
              Forgot password?
            </button>
          </div>

          {/* Login Button */}
          <button
            type="submit"
            disabled={isLoading}
            style={{
              backgroundColor: "#061A3E",
              borderRadius: "10px",
              color: "#FFFFFF",
              fontSize: "14.5px",
              fontWeight: 700,
              border: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              boxShadow: "0 2px 4px rgba(6, 26, 62, 0.25)",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
            className="h-10 sm:h-11 lg:h-12 mt-2.5 sm:mt-4 interactive-btn hover:bg-[#0B2A5B] active:scale-[0.98] disabled:opacity-75 cursor-pointer group"
          >
            {isLoading ? (
              <span>Signing in…</span>
            ) : (
              <>
                <span>Login</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </>
            )}
          </button>

          {/* Request New Login Link */}
          <div className="mt-2 sm:mt-3 text-center">
            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setActiveModal("register");
              }}
              style={{ color: "#0B2A5B", fontSize: "12px", fontWeight: 600 }}
              className="hover:underline cursor-pointer"
            >
              New staff member? Request login access
            </button>
          </div>

          {/* Footer line: Secure session · Role-based access */}
          <div
            style={{ color: "#5B6B84", fontSize: "11px", marginTop: "10px" }}
            className="flex items-center justify-center gap-1.5"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" />
            <span>Secure role-based access · Valibhoy CC</span>
          </div>
        </form>

        {/* Forgot Password Modal */}
        {activeModal === "forgot" && typeof document !== "undefined" && createPortal(
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setActiveModal("none")}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleForgotSubmit}
              className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-2xl bg-white border border-[#EFE4CC] p-5 shadow-2xl space-y-3.5"
            >
              <h3 className="text-[16px] font-bold text-[#0B2A5B]">Request Password Reset</h3>
              <p className="text-[12.5px] text-[#5B6474]">
                Your request will be sent to Admin to assign a new password.
              </p>
              {modalError && (
                <p className="text-[12px] font-semibold text-[#C62828] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                  {modalError}
                </p>
              )}
              <div>
                <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">User ID *</label>
                <input
                  type="text"
                  value={forgotUserId}
                  onChange={(e) => setForgotUserId(e.target.value)}
                  placeholder="Enter your user ID"
                  className="w-full h-10 px-3 rounded-xl border border-[#D6C5A2] text-[13.5px] text-[#061A3E] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">Reason / Note (optional)</label>
                <input
                  type="text"
                  value={forgotNote}
                  onChange={(e) => setForgotNote(e.target.value)}
                  placeholder="e.g. Locked out on phone"
                  className="w-full h-10 px-3 rounded-xl border border-[#D6C5A2] text-[13.5px] text-[#061A3E] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveModal("none")}
                  className="px-4 py-2 rounded-xl border border-[#EFE4CC] text-[12.5px] font-bold text-[#5B6474] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={modalBusy}
                  className="px-4 py-2 rounded-xl bg-[#0B2A5B] text-white text-[12.5px] font-bold cursor-pointer disabled:opacity-60"
                >
                  {modalBusy ? "Sending…" : "Notify Admin"}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

        {/* Request New Login Modal */}
        {activeModal === "register" && typeof document !== "undefined" && createPortal(
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setActiveModal("none")}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleRegisterSubmit}
              className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-2xl bg-white border border-[#EFE4CC] p-5 shadow-2xl space-y-3"
            >
              <h3 className="text-[16px] font-bold text-[#0B2A5B]">Request New Login Account</h3>
              <p className="text-[12.5px] text-[#5B6474]">
                New logins stay pending until reviewed and approved by Admin.
              </p>
              {modalError && (
                <p className="text-[12px] font-semibold text-[#C62828] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                  {modalError}
                </p>
              )}
              <div>
                <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">Full Name *</label>
                <input
                  type="text"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="e.g. Yusuf Patel"
                  className="w-full h-10 px-3 rounded-xl border border-[#D6C5A2] text-[13.5px] text-[#061A3E] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">Desired User ID *</label>
                <input
                  type="text"
                  value={regUserId}
                  onChange={(e) => setRegUserId(e.target.value)}
                  placeholder="e.g. yusuf"
                  className="w-full h-10 px-3 rounded-xl border border-[#D6C5A2] text-[13.5px] text-[#061A3E] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">Role *</label>
                <select
                  value={regRole}
                  onChange={(e) => setRegRole(e.target.value as "Manager" | "Accountant" | "Staff")}
                  className="w-full h-10 px-3 rounded-xl border border-[#D6C5A2] text-[13.5px] text-[#061A3E] font-semibold focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                >
                  <option value="Staff">Staff</option>
                  <option value="Manager">Manager</option>
                  <option value="Accountant">Accountant</option>
                </select>
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">Password (min 6 chars) *</label>
                <input
                  type="password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full h-10 px-3 rounded-xl border border-[#D6C5A2] text-[13.5px] text-[#061A3E] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveModal("none")}
                  className="px-4 py-2 rounded-xl border border-[#EFE4CC] text-[12.5px] font-bold text-[#5B6474] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={modalBusy}
                  className="px-4 py-2 rounded-xl bg-[#0B2A5B] text-white text-[12.5px] font-bold cursor-pointer disabled:opacity-60"
                >
                  {modalBusy ? "Submitting…" : "Submit Request"}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
      </div>
    </>
  );
}
