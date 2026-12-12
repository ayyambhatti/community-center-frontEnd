"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  CheckSquare,
  BarChart3,
  Users,
  History,
  Settings,
  Check,
  X,
  Printer,
  Download,
  UserPlus,
  Trash2,
  ShieldAlert,
  MapPin,
  Wallet,
  Building2,
  RotateCcw,
  Save,
  ArrowLeft,
  Eye,
  EyeOff,
  Pencil,
  KeyRound,
  Search,
  ExternalLink,
  Crosshair,
  MonitorSmartphone,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  useDashboard,
  type SystemSettingsState,
} from "@/lib/context/DashboardContext";
import { PERMISSION_MODULES, type ApprovalItem, type SystemUser } from "@/lib/mock/dashboard";
import PageShell from "@/components/common/PageShell";
import TabBar, { TabItem } from "@/components/common/TabBar";
import StatusBadge from "@/components/common/StatusBadge";
import ApprovalDetailModal from "@/components/features/ApprovalDetailModal";
import NumericInput from "@/components/common/NumericInput";
import {
  calculateDistanceMeters,
  formatDistanceMeters,
  formatPingResultMessage,
  isWithinGeofence,
} from "@/lib/utils/geofence";

export type AdminTab = "settings" | "approvals" | "reports" | "users" | "audit";

const ROLE_OPTIONS: SystemUser["role"][] = ["Admin", "Manager", "Accountant", "Staff"];

const ROLE_BADGE_STYLES: Record<SystemUser["role"], string> = {
  Admin: "bg-[#0B2A5B] text-[#F4CF6A] border-[#0B2A5B]",
  Manager: "bg-[#ECFDF5] text-[#15803D] border-[#BBF7D0]",
  Accountant: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
  Staff: "bg-[#FAF5EB] text-[#78350F] border-[#EFE4CC]",
};

function SettingsEditor({
  systemSettings,
  isAdmin,
  onSave,
  onReset,
  onClearTestData,
}: {
  systemSettings: SystemSettingsState;
  isAdmin: boolean;
  onSave: (next: Partial<SystemSettingsState>) => Promise<boolean>;
  onReset: () => Promise<unknown> | void;
  onClearTestData: () => Promise<{ ok: boolean; error?: string; totalDeleted?: number }>;
}) {
  const [draft, setDraftState] = useState<SystemSettingsState>(systemSettings);
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showClearModal, setShowClearModal] = useState(false);
  const [clearConfirmInput, setClearConfirmInput] = useState("");
  const [clearingTestData, setClearingTestData] = useState(false);
  const [clearResultMsg, setClearResultMsg] = useState<string | null>(null);
  const [clearErrorMsg, setClearErrorMsg] = useState<string | null>(null);
  const [deviceGps, setDeviceGps] = useState<{
    status: "idle" | "checking" | "ready" | "error";
    lat: number | null;
    lon: number | null;
    accuracy: number | null;
    message?: string;
  }>({ status: "idle", lat: null, lon: null, accuracy: null });

  const readDeviceGps = () => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      setDeviceGps({
        status: "error",
        lat: null,
        lon: null,
        accuracy: null,
        message: "Browser GPS unavailable on this device.",
      });
      return;
    }
    setDeviceGps((prev) => ({ ...prev, status: "checking", message: undefined }));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDeviceGps({
          status: "ready",
          lat: Number(pos.coords.latitude.toFixed(7)),
          lon: Number(pos.coords.longitude.toFixed(7)),
          accuracy: Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null,
        });
      },
      () => {
        setDeviceGps({
          status: "error",
          lat: null,
          lon: null,
          accuracy: null,
          message: "Enable browser location permission to view your current GPS coordinates.",
        });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
    );
  };

  useEffect(() => {
    readDeviceGps();
  }, []);

  // Sync hydrated / server-updated settings into the form whenever the user has not edited fields locally
  useEffect(() => {
    if (!isDirty) {
      setDraftState(systemSettings);
    }
  }, [systemSettings, isDirty]);

  const setDraft = (
    updater: SystemSettingsState | ((prev: SystemSettingsState) => SystemSettingsState)
  ) => {
    setIsDirty(true);
    setSaveError(null);
    setDraftState(updater);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSavedNotice(false);
    try {
      const normalizedDraft: SystemSettingsState = {
        ...draft,
        maxUploadSizeMb: Math.min(50, Math.max(1, draft.maxUploadSizeMb || 5)),
        geofenceRadiusMeters: Math.max(1, draft.geofenceRadiusMeters || 200),
        baseRentPerFloor: Math.max(0, draft.baseRentPerFloor || 0),
        acSurchargePerFloor: Math.max(0, draft.acSurchargePerFloor || 0),
        defaultSecurityDeposit: Math.max(0, draft.defaultSecurityDeposit || 0),
        electricityRatePerUnit: Math.max(0, draft.electricityRatePerUnit ?? 15),
      };
      const ok = await onSave(normalizedDraft);
      if (ok) {
        setIsDirty(false);
        setSavedNotice(true);
      } else {
        setSaveError("Could not save settings to server. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {saveError && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-[13px] font-bold text-[#C62828] flex items-center justify-between gap-2"
        >
          <span>{saveError}</span>
          <button
            type="button"
            onClick={() => setSaveError(null)}
            className="text-[#C62828] hover:opacity-75 cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {savedNotice && (
        <div
          role="status"
          className="rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] px-4 py-3 text-[13px] font-bold text-[#15803D] flex items-center justify-between gap-2"
        >
          <span>Admin settings saved successfully.</span>
          <button
            type="button"
            onClick={() => setSavedNotice(false)}
            className="text-[#15803D] hover:opacity-75 cursor-pointer"
            aria-label="Dismiss saved notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Community Centre Profile */}
        <section className="bg-white rounded-2xl border border-[#EFE4CC] p-5 space-y-3.5 shadow-2xs">
          <div className="flex items-center gap-2 text-[#0B2A5B] font-bold text-[15.5px]">
            <Building2 className="w-4 h-4 text-[#C9971C]" />
            <h2>Community Centre Profile</h2>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                Centre Name
              </label>
              <input aria-label="Centre Name"
                type="text"
                value={draft.centreName}
                onChange={(e) => {
                  setSavedNotice(false);
                  setDraft((p) => ({ ...p, centreName: e.target.value }));
                }}
                className="w-full h-10 px-3 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13.5px] font-semibold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                Location
              </label>
              <input aria-label="Location"
                type="text"
                value={draft.centreLocation}
                onChange={(e) => {
                  setSavedNotice(false);
                  setDraft((p) => ({ ...p, centreLocation: e.target.value }));
                }}
                className="w-full h-10 px-3 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13.5px] font-semibold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                  Centre Phone
                </label>
                <input aria-label="Centre Phone"
                  type="text"
                  value={draft.centrePhone || ""}
                  placeholder="e.g. +91 98250 00000"
                  onChange={(e) => {
                    setSavedNotice(false);
                    setDraft((p) => ({ ...p, centrePhone: e.target.value }));
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13.5px] font-semibold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                  Max Upload Size (MB)
                </label>
                <NumericInput
                  aria-label="Max Upload Size (MB)"
                  min={1}
                  max={50}
                  emptyFallback={5}
                  value={draft.maxUploadSizeMb ?? 5}
                  onValueChange={(val) => {
                    setSavedNotice(false);
                    setDraft((p) => ({
                      ...p,
                      maxUploadSizeMb: val,
                    }));
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13.5px] font-semibold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Geo-fence & Alerts Control */}
        <section className="bg-white rounded-2xl border border-[#EFE4CC] p-5 space-y-3.5 shadow-2xs">
          <div className="flex items-center gap-2 text-[#0B2A5B] font-bold text-[15.5px]">
            <MapPin className="w-4 h-4 text-[#C9971C]" />
            <h2>Geo-fence &amp; Attendance Alerts</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                Latitude
              </label>
              <NumericInput
                aria-label="Latitude"
                allowDecimal
                allowNegative
                emptyFallback={0}
                value={draft.geofenceLatitude}
                onValueChange={(val) => {
                  setSavedNotice(false);
                  setDraft((p) => ({
                    ...p,
                    geofenceLatitude: val,
                  }));
                }}
                className="w-full h-10 px-3 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13px] font-semibold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                Longitude
              </label>
              <NumericInput
                aria-label="Longitude"
                allowDecimal
                allowNegative
                emptyFallback={0}
                value={draft.geofenceLongitude}
                onValueChange={(val) => {
                  setSavedNotice(false);
                  setDraft((p) => ({
                    ...p,
                    geofenceLongitude: val,
                  }));
                }}
                className="w-full h-10 px-3 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13px] font-semibold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                Radius (meters)
              </label>
              <NumericInput
                aria-label="Radius (meters)"
                min={1}
                emptyFallback={200}
                value={draft.geofenceRadiusMeters}
                onValueChange={(val) => {
                  setSavedNotice(false);
                  setDraft((p) => ({
                    ...p,
                    geofenceRadiusMeters: val,
                  }));
                }}
                className="w-full h-10 px-3 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13.5px] font-bold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
              />
            </div>
          </div>

          {/* Live Device GPS Coordinates & Centre Coordinate Readout */}
          <div className="rounded-xl bg-[#FAF7F2] border border-[#E5D9BF] p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#0B2A5B]">
                <Crosshair className="w-3.5 h-3.5 text-[#C9971C]" />
                <span>Your Current Device GPS Coordinates</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={readDeviceGps}
                  disabled={deviceGps.status === "checking"}
                  className="text-[11.5px] font-bold text-[#0B2A5B] hover:text-[#C9971C] cursor-pointer disabled:opacity-60"
                >
                  {deviceGps.status === "checking" ? "Reading GPS..." : "Refresh GPS"}
                </button>
                {deviceGps.status === "ready" && deviceGps.lat !== null && deviceGps.lon !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setSavedNotice(false);
                      setDraft((p) => ({
                        ...p,
                        geofenceLatitude: deviceGps.lat!,
                        geofenceLongitude: deviceGps.lon!,
                      }));
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#0B2A5B] text-white text-[11px] font-bold hover:bg-[#071D44] cursor-pointer"
                  >
                    Use Current Location as Centre
                  </button>
                )}
              </div>
            </div>

            {deviceGps.status === "ready" && deviceGps.lat !== null && deviceGps.lon !== null ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[12px]">
                <div className="rounded-lg bg-white border border-[#EFE4CC] px-2.5 py-1.5">
                  <span className="text-[#5B6474] font-medium">Latitude: </span>
                  <span className="notranslate font-mono font-bold text-[#0B2A5B]">
                    {deviceGps.lat.toFixed(6)}
                  </span>
                </div>
                <div className="rounded-lg bg-white border border-[#EFE4CC] px-2.5 py-1.5">
                  <span className="text-[#5B6474] font-medium">Longitude: </span>
                  <span className="notranslate font-mono font-bold text-[#0B2A5B]">
                    {deviceGps.lon.toFixed(6)}
                  </span>
                </div>
                <div className="rounded-lg bg-white border border-[#EFE4CC] px-2.5 py-1.5 flex items-center justify-between gap-2">
                  <span className="text-[#5B6474] font-medium truncate">
                    Dist:{" "}
                    <strong className="text-[#0B2A5B]">
                      {formatDistanceMeters(
                        calculateDistanceMeters(
                          deviceGps.lat,
                          deviceGps.lon,
                          Number(draft.geofenceLatitude || 0),
                          Number(draft.geofenceLongitude || 0)
                        )
                      )}
                    </strong>
                    {deviceGps.accuracy !== null ? ` (±${deviceGps.accuracy}m)` : ""}
                  </span>
                  <a
                    href={`https://maps.google.com/?q=${deviceGps.lat},${deviceGps.lon}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#2563EB] font-bold hover:underline shrink-0"
                  >
                    Map
                  </a>
                </div>
              </div>
            ) : (
              <p className="text-[11.5px] font-medium text-[#5B6474]">
                {deviceGps.status === "checking"
                  ? "Fetching your device latitude and longitude..."
                  : deviceGps.message || "Tap Refresh GPS to detect your current latitude & longitude."}
              </p>
            )}

            <div className="text-[11.5px] text-[#5B6474] flex flex-wrap items-center justify-between gap-2 pt-0.5 border-t border-[#EFE4CC]">
              <span>
                Configured Centre:{" "}
                <strong className="notranslate font-mono text-[#0B2A5B]">
                  {Number(draft.geofenceLatitude || 0).toFixed(6)}, {Number(draft.geofenceLongitude || 0).toFixed(6)}
                </strong>
              </span>
              <a
                href={`https://maps.google.com/?q=${draft.geofenceLatitude},${draft.geofenceLongitude}`}
                target="_blank"
                rel="noreferrer"
                className="text-[11.5px] font-bold text-[#2563EB] hover:underline inline-flex items-center gap-1"
              >
                <span>Open Centre in Maps</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center justify-between gap-3 rounded-xl bg-[#FAF7F2] border border-[#EFE4CC] px-3.5 py-2.5 cursor-pointer">
              <span className="text-[13px] font-semibold text-[#14213D]">
                Require GPS check inside geo-fence for Login, Attendance &amp; premises lock
              </span>
              <input
                type="checkbox"
                checked={draft.requireGpsForCheckIn}
                onChange={(e) => {
                  setSavedNotice(false);
                  setDraft((p) => ({ ...p, requireGpsForCheckIn: e.target.checked }));
                }}
                className="w-4 h-4 accent-[#0B2A5B]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 rounded-xl bg-[#FAF7F2] border border-[#EFE4CC] px-3.5 py-2.5 cursor-pointer">
              <span className="text-[13px] font-semibold text-[#14213D]">
                Route all attendance &amp; geo-fence alerts to Admin
              </span>
              <input
                type="checkbox"
                checked={draft.routeAllAlertsToAdmin}
                onChange={(e) => {
                  setSavedNotice(false);
                  setDraft((p) => ({ ...p, routeAllAlertsToAdmin: e.target.checked }));
                }}
                className="w-4 h-4 accent-[#0B2A5B]"
              />
            </label>
          </div>
        </section>

        {/* Hall Pricing & Booking Governance */}
        <section className="lg:col-span-2 bg-white rounded-2xl border border-[#EFE4CC] p-5 space-y-4 shadow-2xs">
          <div className="flex items-center gap-2 text-[#0B2A5B] font-bold text-[15.5px]">
            <Wallet className="w-4 h-4 text-[#C9971C]" />
            <h2>Hall Pricing &amp; Booking Governance</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                Base Hall Rent / Floor (₹)
              </label>
              <NumericInput
                aria-label="Base Hall Rent / Floor (₹)"
                min={0}
                emptyFallback={0}
                value={draft.baseRentPerFloor}
                onValueChange={(val) => {
                  setSavedNotice(false);
                  setDraft((p) => ({
                    ...p,
                    baseRentPerFloor: Math.max(0, val),
                  }));
                }}
                className="w-full h-10 px-3 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13.5px] font-bold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                A.C. Charges / Floor (₹)
              </label>
              <NumericInput
                aria-label="A.C. Charges / Floor (₹)"
                min={0}
                emptyFallback={0}
                value={draft.acSurchargePerFloor}
                onValueChange={(val) => {
                  setSavedNotice(false);
                  setDraft((p) => ({
                    ...p,
                    acSurchargePerFloor: Math.max(0, val),
                  }));
                }}
                className="w-full h-10 px-3 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13.5px] font-bold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                Default Security Deposit (₹)
              </label>
              <NumericInput
                aria-label="Default Security Deposit (₹)"
                min={0}
                emptyFallback={0}
                value={draft.defaultSecurityDeposit}
                onValueChange={(val) => {
                  setSavedNotice(false);
                  setDraft((p) => ({
                    ...p,
                    defaultSecurityDeposit: Math.max(0, val),
                  }));
                }}
                className="w-full h-10 px-3 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13.5px] font-bold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                Electricity Rate (₹ / unit)
              </label>
              <NumericInput
                aria-label="Electricity Rate (₹ / unit)"
                min={0}
                allowDecimal
                emptyFallback={0}
                value={draft.electricityRatePerUnit ?? 15}
                onValueChange={(val) => {
                  setSavedNotice(false);
                  setDraft((p) => ({
                    ...p,
                    electricityRatePerUnit: Math.max(0, val),
                  }));
                }}
                className="w-full h-10 px-3 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13.5px] font-bold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
              />
            </div>
          </div>

          <div className="space-y-2 pt-1">
            {(
              [
                ["requireBookingAdminApproval", "Require Admin approval for all new non-Admin Bookings"],
                ["requireFreeUseAdminApproval", "Require Admin approval for Free Community / Trustee Use bookings"],
                ["requireUserAdminApproval", "Require Admin approval for new staff Login / Registration requests"],
                ["requirePaymentAdminApproval", "Require Admin approval for Recorded Payments"],
                ["requireCustomerEditAdminApproval", "Require Admin approval for Customer Profile Edits"],
                ["requireExpenseAdminApproval", "Require Admin approval for Expenses"],
                ["requireRefundAdminApproval", "Require Admin approval for Security Deposit Refunds"],
                ["requireRepairAdminApproval", "Require Admin approval for Maintenance & Calendar Blocks"],
                ["requireAttendanceOverrideAdminApproval", "Require Admin approval for Out-of-Geofence Attendance Overrides"],
              ] as const
            ).map(([fieldKey, label]) => (
              <label
                key={fieldKey}
                className="flex items-center justify-between gap-3 rounded-xl bg-[#FAF7F2] border border-[#EFE4CC] px-3.5 py-2.5 cursor-pointer"
              >
                <span className="text-[13px] font-semibold text-[#14213D]">{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(draft[fieldKey])}
                  onChange={(e) => {
                    setSavedNotice(false);
                    setDraft((p) => ({
                      ...p,
                      [fieldKey]: e.target.checked,
                    }));
                  }}
                  className="w-4 h-4 accent-[#0B2A5B]"
                />
              </label>
            ))}
          </div>
        </section>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onReset}
          style={{ minHeight: "42px" }}
          className="interactive-btn px-4 py-2 rounded-xl bg-white border border-[#EFE4CC] text-[#5B6474] text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer hover:border-[#E2B544] hover:text-[#0B2A5B]"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Reset Defaults</span>
        </button>

        <button
          type="submit"
          disabled={saving}
          style={{ minHeight: "42px" }}
          className="interactive-btn px-5 py-2 rounded-xl bg-[#0B2A5B] text-white text-[13.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <Save className="w-4 h-4 text-[#F4CF6A]" />
          <span>{saving ? "Saving..." : "Save Settings"}</span>
        </button>
      </div>

      {isAdmin && (
        <section className="bg-white rounded-2xl border border-red-200 p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-red-700">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <h2 className="text-[15.5px] font-bold">Clear Test Data</h2>
              </div>
              <p className="text-[12.5px] text-[#5B6474] max-w-2xl">
                Permanently deletes all bookings, customers, payments, expenses, deposit refunds,
                maintenance tickets, inspections, attendance logs, approvals, alerts, and audit logs.
                Existing user accounts, role permissions, hall checklist items, and system settings are kept.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setClearConfirmInput("");
                setClearErrorMsg(null);
                setShowClearModal(true);
              }}
              style={{ minHeight: "40px" }}
              className="px-4 py-2 rounded-xl bg-red-600 text-white text-[13px] font-bold inline-flex items-center gap-1.5 hover:bg-red-700 cursor-pointer shrink-0"
            >
              <Trash2 className="w-4 h-4" />
              <span>Clear Test Data</span>
            </button>
          </div>

          {clearResultMsg && (
            <div className="rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#15803D]">
              {clearResultMsg}
            </div>
          )}
          {clearErrorMsg && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-[12.5px] font-semibold text-red-700">
              {clearErrorMsg}
            </div>
          )}

          {showClearModal &&
            typeof document !== "undefined" &&
            createPortal(
              <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="w-full max-w-md bg-white rounded-2xl border border-[#EFE4CC] shadow-2xl p-5 sm:p-6 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2 text-red-700">
                      <ShieldAlert className="w-5 h-5 shrink-0" />
                      <h3 className="text-[16px] font-bold">Confirm Clear All Test Data</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => !clearingTestData && setShowClearModal(false)}
                      className="text-[#5B6474] hover:text-[#0B2A5B] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-[13px] text-[#5B6474] leading-relaxed">
                    This will permanently delete all operational records across the live database
                    while keeping your Admin &amp; staff logins and system settings intact. Type{" "}
                    <span className="font-mono font-bold text-[#0B2A5B]">CLEAR</span> below to confirm.
                  </p>

                  <input
                    type="text"
                    value={clearConfirmInput}
                    onChange={(e) => setClearConfirmInput(e.target.value)}
                    placeholder="Type CLEAR to confirm"
                    autoFocus
                    className="w-full h-10 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] px-3 text-[13.5px] font-semibold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-red-400"
                  />

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={clearingTestData}
                      onClick={() => setShowClearModal(false)}
                      className="px-4 py-2 rounded-xl border border-[#EFE4CC] bg-white text-[13px] font-semibold text-[#5B6474] hover:text-[#0B2A5B] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={clearConfirmInput.trim() !== "CLEAR" || clearingTestData}
                      onClick={async () => {
                        setClearingTestData(true);
                        setClearErrorMsg(null);
                        setClearResultMsg(null);
                        const result = await onClearTestData();
                        setClearingTestData(false);
                        setShowClearModal(false);
                        if (result.ok) {
                          setClearResultMsg(
                            `Cleared ${result.totalDeleted ?? 0} test record(s). User accounts and system settings were kept.`
                          );
                        } else {
                          setClearErrorMsg(result.error || "Failed to clear test data.");
                        }
                      }}
                      className="px-4 py-2 rounded-xl bg-red-600 text-white text-[13px] font-bold hover:bg-red-700 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {clearingTestData ? "Clearing..." : "Confirm & Clear"}
                    </button>
                  </div>
                </div>
              </div>,
              document.body
            )}
        </section>
      )}
    </form>
  );
}

export default function AdminHub({
  initialTab = "settings",
  title = "Admin Settings",
  subtitle = "Manage centre configuration, geo-fence limits, approvals, reports, and activity.",
}: {
  initialTab?: AdminTab;
  title?: string;
  subtitle?: string;
}) {
  const {
    role,
    approvals,
    decideApproval,
    bookings,
    applicants,
    payments,
    expenses,
    refunds,
    tickets,
    staffAttendanceLogs,
    staffLeaveRequests,
    users,
    sessions,
    refreshSessions,
    pingSessionLocation,
    revokeSession,
    revokeOtherSessions,
    rolePermissions,
    toggleUserActive,
    addUser,
    updateUser,
    decideUserApproval,
    removeUser,
    auditLogs,
    systemSettings,
    updateSystemSettings,
    resetSystemSettings,
    resetTestData,
    updateRolePermission,
  } = useDashboard();

  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [reportCategory, setReportCategory] = useState<"Bookings" | "Money">("Bookings");
  const [settingsVersion, setSettingsVersion] = useState(0);
  const [approvalTypeFilter, setApprovalTypeFilter] = useState<
    "All" | "Bookings" | "Payments" | "Refunds" | "Maintenance" | "Users"
  >("All");
  const [auditModuleFilter, setAuditModuleFilter] = useState<string>("All");
  const [auditSearch, setAuditSearch] = useState("");
  const [selectedApprovalId, setSelectedApprovalId] = useState<string | null>(null);
  const selectedApproval: ApprovalItem | null = useMemo(
    () => (selectedApprovalId ? approvals.find((a) => a.id === selectedApprovalId) || null : null),
    [approvals, selectedApprovalId]
  );

  // Add / Filter / Edit / Remove User UI state
  const [roleFilter, setRoleFilter] = useState<"All" | SystemUser["role"]>("All");
  const [showAddUser, setShowAddUser] = useState(false);
  const [newName, setNewName] = useState("");
  const [newUserId, setNewUserId] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [newRole, setNewRole] = useState<SystemUser["role"]>("Manager");
  const [userFormError, setUserFormError] = useState<string | null>(null);
  const [revealedPasswordIds, setRevealedPasswordIds] = useState<Record<string, boolean>>({});
  const [editingUser, setEditingUser] = useState<SystemUser | null>(null);
  const [editName, setEditName] = useState("");
  const [editUserId, setEditUserId] = useState("");
  const [editRole, setEditRole] = useState<SystemUser["role"]>("Manager");
  const [editPassword, setEditPassword] = useState("");
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [editActive, setEditActive] = useState(true);
  const [editUserError, setEditUserError] = useState<string | null>(null);
  const [sessionBusyId, setSessionBusyId] = useState<string | null>(null);
  const [pingBusyId, setPingBusyId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);
  const [refreshingSessions, setRefreshingSessions] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [pendingDeleteUser, setPendingDeleteUser] = useState<SystemUser | null>(null);

  useEffect(() => {
    if (!editingUser && !pendingDeleteUser) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (pendingDeleteUser) setPendingDeleteUser(null);
        else if (editingUser) setEditingUser(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingUser, pendingDeleteUser]);

  const visibleUsers = useMemo(() => {
    if (roleFilter === "All") return users;
    return users.filter((u) => u.role === roleFilter);
  }, [users, roleFilter]);

  if (role !== "admin") {
    return (
      <PageShell title="Restricted Module" subtitle="Admin privileges required">
        <div className="bg-white rounded-2xl border border-[#EFE4CC] p-8 max-w-lg mx-auto text-center space-y-4 shadow-2xs">
          <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#C62828] mx-auto flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-[18px] font-bold text-[#0B2A5B]">Admin Access Only</h2>
            <p className="text-[13.5px] text-[#5B6474]">
              Users and Admin Settings modules are visible only when signed in as Admin.
            </p>
          </div>
          <Link
            href="/dashboard"
            className="interactive-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B2A5B] text-white text-[13.5px] font-bold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Dashboard</span>
          </Link>
        </div>
      </PageShell>
    );
  }

  const pendingApprovals = approvals.filter((a) => a.status === "Pending").length;
  const totalCollected = payments.reduce((s, p) => s + p.amount, 0);
  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
  const activeAdminsCount = users.filter((u) => u.role === "Admin").length;

  const tabs: TabItem<AdminTab>[] = [
    { id: "settings", label: "Settings", icon: Settings },
    { id: "users", label: "Users", icon: Users, count: users.length },
    { id: "approvals", label: "Approvals", icon: CheckSquare, count: pendingApprovals },
    { id: "reports", label: "Reports", icon: BarChart3 },
    { id: "audit", label: "Activity Log", icon: History, count: auditLogs.length },
  ];

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    const cleanId = newUserId.trim().toLowerCase().replace(/\s+/g, "");
    const cleanPassword = newPassword.trim();

    if (!cleanName || !cleanId || !cleanPassword) {
      setUserFormError("Please enter Name, User ID, and Password.");
      return;
    }
    if (cleanPassword.length < 6) {
      setUserFormError("Password must be at least 6 characters.");
      return;
    }
    if (users.some((u) => u.userId.toLowerCase() === cleanId)) {
      setUserFormError(`User ID "${cleanId}" already exists.`);
      return;
    }

    addUser({ name: cleanName, userId: cleanId, role: newRole, password: cleanPassword });
    setNewName("");
    setNewUserId("");
    setNewPassword("");
    setShowNewPassword(false);
    setNewRole("Manager");
    setUserFormError(null);
    setShowAddUser(false);
  };

  const openEditUserModal = (user: SystemUser) => {
    setEditingUser(user);
    setEditName(user.name);
    setEditUserId(user.userId);
    setEditRole(user.role);
    setEditPassword(user.password || "");
    setShowEditPassword(false);
    setEditActive(user.active);
    setEditUserError(null);
  };

  const handleSaveEditUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    const cleanName = editName.trim();
    const cleanId = editUserId.trim().toLowerCase().replace(/\s+/g, "");
    const cleanPassword = editPassword.trim();

    if (!cleanName || !cleanId) {
      setEditUserError("Name and User ID are required.");
      return;
    }
    if (cleanPassword && cleanPassword.length < 6) {
      setEditUserError("Password must be at least 6 characters.");
      return;
    }
    if (users.some((u) => u.id !== editingUser.id && u.userId.toLowerCase() === cleanId)) {
      setEditUserError(`User ID "${cleanId}" is already used by another account.`);
      return;
    }

    updateUser(editingUser.id, {
      name: cleanName,
      userId: cleanId,
      role: editRole,
      active: editActive,
      ...(cleanPassword ? { password: cleanPassword } : {}),
    });
    setEditingUser(null);
  };

  const handleExportCSV = () => {
    const rows = [
      ["Receipt", "Event", "Applicant", "Hall", "Date", "Rent", "Paid", "Status"],
      ...bookings.map((b) => [
        b.receiptNo,
        b.eventTitle,
        b.applicantName,
        b.hall,
        b.dateLabel,
        String(b.rent),
        String(b.paid),
        b.status,
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${v}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "community-centre-bookings.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PageShell title={title} subtitle={subtitle}>
      <div className="no-print">
        <TabBar tabs={tabs} activeTab={activeTab} onChange={setActiveTab} ariaLabel="Admin tabs" />
      </div>

      <div key={activeTab} className="animate-tab-enter">
        {activeTab === "settings" && (
          <SettingsEditor
            key={settingsVersion}
            systemSettings={systemSettings}
            isAdmin={role === "admin"}
            onSave={(next) => updateSystemSettings(next)}
            onReset={async () => {
              await resetSystemSettings();
              setSettingsVersion((v) => v + 1);
            }}
            onClearTestData={resetTestData}
          />
        )}

        {activeTab === "approvals" && (() => {
          const matchesApprovalFilter = (item: ApprovalItem) => {
            if (approvalTypeFilter === "All") return true;
            if (approvalTypeFilter === "Bookings") {
              return ["Booking", "Free Hall Use", "Booking Cancellation"].includes(item.type);
            }
            if (approvalTypeFilter === "Payments") {
              return ["Record Payment", "Expense"].includes(item.type);
            }
            if (approvalTypeFilter === "Refunds") {
              return item.type === "Deposit Refund";
            }
            if (approvalTypeFilter === "Maintenance") {
              return ["Repair Cost", "Hall Block"].includes(item.type);
            }
            return [
              "User Access",
              "Password Reset",
              "Customer Edit",
              "Attendance Override",
              "Leave Application",
            ].includes(item.type);
          };

          const filteredApprovals = approvals.filter(matchesApprovalFilter);
          const pendingList = filteredApprovals.filter((a) => a.status === "Pending");
          const decidedList = filteredApprovals.filter((a) => a.status !== "Pending");

          const renderApprovalCard = (item: ApprovalItem) => (
            <div
              key={item.id}
              onClick={() => setSelectedApprovalId(item.id)}
              className="interactive-row bg-white rounded-2xl border border-[#EFE4CC] hover:border-[#E2B544] transition-colors p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11.5px] font-bold px-2.5 py-0.5 rounded-full bg-[#FAF5EB] border border-[#EFE4CC] text-[#0B2A5B]">
                    {item.type}
                  </span>
                  <h3 className="font-bold text-[#0B2A5B] text-[15.5px]">{item.title}</h3>
                  <StatusBadge status={item.status} />
                </div>
                <p className="text-[13px] text-[#5B6474]">{item.detail}</p>
                <p className="text-[13px] font-bold text-[#0B2A5B]">
                  Amount: {item.amountLabel} · Requested by {item.requester}
                  <span className="ml-2 text-[12px] font-semibold text-[#8A6200] underline-offset-2 hover:underline">
                    View details →
                  </span>
                </p>
                {item.adminNote && (
                  <p className="text-[12px] text-[#1D4ED8] font-medium">
                    Admin Note: {item.adminNote}
                  </p>
                )}
              </div>

              <div
                className="flex flex-wrap items-center gap-2 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => setSelectedApprovalId(item.id)}
                  style={{ minHeight: "42px" }}
                  className="interactive-btn px-3.5 py-2 rounded-xl bg-[#FAF5EB] border border-[#EFE4CC] text-[#0B2A5B] text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer hover:border-[#E2B544]"
                >
                  <Eye className="w-4 h-4 text-[#C9971C]" />
                  <span>Details</span>
                </button>

                {item.status === "Pending" && (
                  <>
                    <button
                      type="button"
                      onClick={() => decideApproval(item.id, "Approved")}
                      style={{ minHeight: "42px" }}
                      className="interactive-btn px-4 py-2 rounded-xl bg-[#15803D] text-white text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => decideApproval(item.id, "Rejected")}
                      style={{ minHeight: "42px" }}
                      className="interactive-btn px-4 py-2 rounded-xl bg-white border border-red-300 text-[#C62828] text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      <span>Reject</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          );

          return (
            <div className="space-y-5">
              {/* Approval Type Filter Tabs */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["All", "All"],
                    ["Bookings", "Bookings"],
                    ["Payments", "Payments & Expenses"],
                    ["Refunds", "Deposit Refunds"],
                    ["Maintenance", "Maintenance"],
                    ["Users", "Users & Access"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setApprovalTypeFilter(key)}
                    className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-bold border cursor-pointer transition-colors ${approvalTypeFilter === key
                      ? "bg-[#0B2A5B] text-white border-[#0B2A5B]"
                      : "bg-white text-[#14213D] border-[#EFE4CC] hover:border-[#E2B544]"
                      }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Pending Requests */}
              <div className="space-y-3">
                <h2 className="text-[14px] font-extrabold uppercase tracking-wide text-[#0B2A5B]">
                  Pending Requests ({pendingList.length})
                </h2>
                {pendingList.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-[#EFE4CC] p-6 text-center text-[13.5px] text-[#5B6474]">
                    No pending approval requests in this category.
                  </div>
                ) : (
                  pendingList.map(renderApprovalCard)
                )}
              </div>

              {/* Recent Decisions */}
              {decidedList.length > 0 && (
                <div className="space-y-3 pt-2">
                  <h2 className="text-[14px] font-extrabold uppercase tracking-wide text-[#5B6474]">
                    Recent Decisions ({decidedList.length})
                  </h2>
                  {decidedList.map(renderApprovalCard)}
                </div>
              )}

              <ApprovalDetailModal
                item={selectedApproval}
                onClose={() => setSelectedApprovalId(null)}
                onDecide={decideApproval}
                bookings={bookings}
                payments={payments}
                expenses={expenses}
                refunds={refunds}
                tickets={tickets}
                applicants={applicants}
                users={users}
                staffAttendanceLogs={staffAttendanceLogs}
                staffLeaveRequests={staffLeaveRequests}
              />
            </div>
          );
        })()}

        {activeTab === "reports" && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="interactive-card bg-white rounded-2xl border border-[#EFE4CC] p-5">
                <div className="text-[12.5px] text-[#5B6474] font-semibold">Total Bookings</div>
                <div className="text-[28px] font-extrabold text-[#0B2A5B] mt-1">
                  {bookings.length}
                </div>
              </div>
              <div className="interactive-card bg-white rounded-2xl border border-[#EFE4CC] p-5">
                <div className="text-[12.5px] text-[#5B6474] font-semibold">Money Collected</div>
                <div className="text-[28px] font-extrabold text-[#15803D] mt-1">
                  ₹{totalCollected.toLocaleString("en-IN")}
                </div>
              </div>
              <div className="interactive-card bg-white rounded-2xl border border-[#EFE4CC] p-5">
                <div className="text-[12.5px] text-[#5B6474] font-semibold">Total Expenses</div>
                <div className="text-[28px] font-extrabold text-[#C62828] mt-1">
                  ₹{totalExpenses.toLocaleString("en-IN")}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#EFE4CC] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-2">
                  {(["Bookings", "Money"] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setReportCategory(cat)}
                      className={`px-4 py-2 rounded-xl text-[13px] font-semibold cursor-pointer ${reportCategory === cat
                        ? "bg-[#0B2A5B] text-white"
                        : "bg-[#FAF5EB] text-[#0B2A5B] border border-[#EFE4CC]"
                        }`}
                    >
                      {cat} Summary
                    </button>
                  ))}
                </div>

                <div className="no-print flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    style={{ minHeight: "40px" }}
                    className="interactive-btn px-3.5 py-2 rounded-xl bg-[#FAF5EB] border border-[#E2B544] text-[#0B2A5B] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Print / PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCSV}
                    style={{ minHeight: "40px" }}
                    className="interactive-btn px-3.5 py-2 rounded-xl bg-[#0B2A5B] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Excel CSV</span>
                  </button>
                </div>
              </div>

              {reportCategory === "Bookings" ? (
                <div className="space-y-2.5">
                  {bookings.map((b) => (
                    <div
                      key={b.id}
                      className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#EFE4CC] flex flex-wrap justify-between gap-2 text-[13.5px]"
                    >
                      <span>
                        <strong>#{b.receiptNo}</strong> · {b.eventTitle} ({b.applicantName})
                      </span>
                      <span className="font-bold text-[#0B2A5B]">
                        Paid ₹{b.paid.toLocaleString("en-IN")} / ₹
                        {(b.rent + b.deposit).toLocaleString("en-IN")}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {payments.map((p) => (
                    <div
                      key={p.id}
                      className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#EFE4CC] flex flex-wrap justify-between gap-2 text-[13.5px]"
                    >
                      <span>
                        <strong>{p.receiptNo}</strong> · {p.applicantName} ({p.mode})
                      </span>
                      <span className="font-bold text-[#15803D]">
                        ₹{p.amount.toLocaleString("en-IN")}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "users" && (
          <div className="space-y-4">
            {/* Active Website Sessions (Admin-only IG-style session monitor & remote sign-out) */}
            {role === "admin" && (
              <div className="bg-white rounded-2xl border border-[#EFE4CC] p-4 sm:p-5 space-y-3.5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <MonitorSmartphone className="w-4.5 h-4.5 text-[#0B2A5B]" />
                      <h2 className="text-[16px] font-bold text-[#0B2A5B]">
                        Active Website Sessions
                      </h2>
                      <span className="px-2 py-0.5 rounded-full bg-[#E2B544]/20 text-[#0B2A5B] text-[11px] font-bold">
                        {sessions.length} Active
                      </span>
                    </div>
                    <p className="text-[12.5px] text-[#5B6474] mt-0.5">
                      Monitor all currently signed-in devices (including your current Admin access) with Device ID, IP address &amp; GPS coordinates, and sign out any session remotely.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={refreshingSessions}
                      onClick={async () => {
                        setRefreshingSessions(true);
                        await refreshSessions();
                        setRefreshingSessions(false);
                      }}
                      className="h-9 px-3 rounded-xl border border-[#EFE4CC] bg-[#FAF7F2] text-[#0B2A5B] text-[12px] font-bold inline-flex items-center gap-1.5 hover:border-[#E2B544] cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${refreshingSessions ? "animate-spin" : ""}`} />
                      <span>Refresh</span>
                    </button>

                    {sessions.some((s) => !s.isCurrentSession) && (
                      <button
                        type="button"
                        disabled={revokingOthers}
                        onClick={async () => {
                          setRevokingOthers(true);
                          setSessionNotice(null);
                          const res = await revokeOtherSessions();
                          setRevokingOthers(false);
                          if (res.ok) {
                            setSessionNotice(`Signed out ${res.revokedCount ?? 0} other active session(s).`);
                          }
                        }}
                        className="h-9 px-3.5 rounded-xl bg-red-600 text-white text-[12px] font-bold inline-flex items-center gap-1.5 hover:bg-red-700 cursor-pointer disabled:opacity-60"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{revokingOthers ? "Signing out..." : "Sign Out All Others"}</span>
                      </button>
                    )}
                  </div>
                </div>

                {sessionNotice && (
                  <div className="rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] px-3.5 py-2 text-[12.5px] font-semibold text-[#15803D]">
                    {sessionNotice}
                  </div>
                )}

                {sessions.length === 0 ? (
                  <div className="rounded-xl bg-[#FAF7F2] border border-[#EFE4CC] p-4 text-[13px] text-[#5B6474] text-center">
                    No active sessions recorded yet. New logins appear here automatically.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {sessions.map((sess) => {
                      const hasGps =
                        sess.latitude !== null &&
                        sess.longitude !== null &&
                        Number.isFinite(sess.latitude) &&
                        Number.isFinite(sess.longitude);
                      const distMeters = hasGps
                        ? calculateDistanceMeters(
                            sess.latitude as number,
                            sess.longitude as number,
                            systemSettings.geofenceLatitude,
                            systemSettings.geofenceLongitude
                          )
                        : null;
                      const isInsideGeo =
                        distMeters !== null
                          ? isWithinGeofence(distMeters, systemSettings.geofenceRadiusMeters)
                          : null;
                      const formatRelTime = (iso: string | null) => {
                        if (!iso) return "Just now";
                        const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
                        if (diffSec < 45) return "Just now";
                        if (diffSec < 60) return `${diffSec}s ago`;
                        const mins = Math.floor(diffSec / 60);
                        if (mins < 60) return `${mins}m ago`;
                        const hrs = Math.floor(mins / 60);
                        if (hrs < 24) return `${hrs}h ago`;
                        return new Date(iso).toLocaleDateString("en-IN", {
                          timeZone: "Asia/Kolkata",
                          day: "2-digit",
                          month: "short",
                        });
                      };
                      const roleBadgeClass =
                        ROLE_BADGE_STYLES[(sess.role as SystemUser["role"]) || "Staff"] ||
                        ROLE_BADGE_STYLES.Staff;

                      return (
                        <div
                          key={sess.id}
                          className={`rounded-2xl border p-4 space-y-2.5 transition-all ${
                            sess.isCurrentSession
                              ? "bg-[#F4FBF7] border-[#86EFAC]"
                              : "bg-[#FAF7F2]/60 border-[#EFE4CC]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="inline-block w-2 h-2 rounded-full bg-[#16A34A] animate-pulse shrink-0" />
                                <span className="font-bold text-[#0B2A5B] text-[14.5px] truncate">
                                  {sess.name}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${roleBadgeClass}`}
                                >
                                  {sess.role}
                                </span>
                                {sess.isCurrentSession && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#15803D] text-white text-[10.5px] font-bold">
                                    <ShieldCheck className="w-3 h-3" />
                                    <span>Current Admin Access</span>
                                  </span>
                                )}
                              </div>
                              <div className="text-[12px] text-[#5B6474] mt-0.5">
                                User ID: <strong className="text-[#0B2A5B]">{sess.userId}</strong> · Active{" "}
                                {formatRelTime(sess.lastSeenAt)}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {!sess.isCurrentSession && (
                                <button
                                  type="button"
                                  disabled={pingBusyId === sess.id}
                                  onClick={async () => {
                                    setPingBusyId(sess.id);
                                    setSessionNotice(null);
                                    const res = await pingSessionLocation(sess.id);
                                    setPingBusyId(null);
                                    setSessionNotice(formatPingResultMessage(res, sess.name));
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl bg-white border border-[#EFE4CC] hover:border-[#E2B544] text-[#0B2A5B] text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-55"
                                >
                                  <Crosshair className="w-3.5 h-3.5 text-[#C9971C]" />
                                  <span>{pingBusyId === sess.id ? "..." : "Ping Location"}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={sessionBusyId === sess.id}
                                onClick={async () => {
                                  setSessionBusyId(sess.id);
                                  setSessionNotice(null);
                                  const res = await revokeSession(sess.id);
                                  setSessionBusyId(null);
                                  if (res.ok && !sess.isCurrentSession) {
                                    setSessionNotice(`Signed out ${sess.name} (${sess.deviceLabel || sess.userId}).`);
                                  }
                                }}
                                className={`px-3 py-1.5 rounded-xl text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer border disabled:opacity-55 ${
                                  sess.isCurrentSession
                                    ? "bg-white border-[#BBF7D0] text-[#15803D] hover:bg-red-50 hover:text-red-700 hover:border-red-200"
                                    : "bg-white border-red-200 text-red-700 hover:bg-red-600 hover:text-white"
                                }`}
                              >
                                <LogOut className="w-3.5 h-3.5" />
                                <span>{sessionBusyId === sess.id ? "..." : "Sign Out"}</span>
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-[#E5D9BF]/70 text-[11.5px]">
                            <div>
                              <div className="text-[#5B6474] font-medium">Device &amp; ID</div>
                              <div className="font-semibold text-[#0B2A5B] truncate">
                                {sess.deviceLabel || "Web Browser"}
                              </div>
                              <div className="notranslate font-mono text-[10.5px] text-[#6B6560] truncate">
                                {sess.deviceId || "—"}
                              </div>
                            </div>

                            <div>
                              <div className="text-[#5B6474] font-medium">IP Address</div>
                              <div className="notranslate font-mono font-semibold text-[#0B2A5B] truncate">
                                {sess.ipAddress || "Unavailable"}
                              </div>
                              <div className="text-[10.5px] text-[#6B6560]">
                                Signed in{" "}
                                {sess.createdAt
                                  ? new Date(sess.createdAt).toLocaleTimeString("en-IN", {
                                      timeZone: "Asia/Kolkata",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                      hour12: true,
                                    })
                                  : "—"}
                              </div>
                            </div>

                            <div>
                              <div className="text-[#5B6474] font-medium">GPS Location</div>
                              {hasGps ? (
                                <>
                                  <a
                                    href={`https://maps.google.com/?q=${sess.latitude},${sess.longitude}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="notranslate inline-flex items-center gap-1 font-mono font-semibold text-[#2563EB] hover:underline"
                                  >
                                    <span>
                                      {Number(sess.latitude).toFixed(5)},{" "}
                                      {Number(sess.longitude).toFixed(5)}
                                    </span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                  {distMeters !== null && (
                                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10.5px]">
                                      <span
                                        className={`px-1.5 py-0.5 rounded font-bold border ${
                                          isInsideGeo
                                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                            : "bg-red-50 text-[#C62828] border-red-200"
                                        }`}
                                      >
                                        {isInsideGeo ? "Inside Premises" : "Outside Premises"}
                                      </span>
                                      <span className="text-[#5B6474]">
                                        {formatDistanceMeters(distMeters)} from centre
                                      </span>
                                    </div>
                                  )}
                                </>
                              ) : (
                                <div className="text-[#6B6560]">GPS not granted</div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Users Toolbar: Role Filter + Add User CTA */}
            <div className="bg-white rounded-2xl border border-[#EFE4CC] p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {(["All", ...ROLE_OPTIONS] as const).map((r) => {
                  const active = roleFilter === r;
                  const count = r === "All" ? users.length : users.filter((u) => u.role === r).length;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRoleFilter(r)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold cursor-pointer border transition-all ${active
                        ? "bg-[#0B2A5B] text-white border-[#0B2A5B]"
                        : "bg-[#FAF7F2] text-[#14213D] border-[#EFE4CC] hover:border-[#E2B544]"
                        }`}
                    >
                      <span>{r}</span>
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10.5px] ${active ? "bg-[#E2B544] text-[#041535]" : "bg-white text-[#0B2A5B]"
                          }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setUserFormError(null);
                  setShowAddUser((prev) => !prev);
                }}
                style={{ minHeight: "40px" }}
                className="interactive-btn px-4 py-2 rounded-xl bg-[#0B2A5B] text-white text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-4 h-4 text-[#F4CF6A]" />
                <span>{showAddUser ? "Cancel" : "Add User"}</span>
              </button>
            </div>

            {/* Add User Form */}
            {showAddUser && (
              <form
                onSubmit={handleAddUser}
                className="bg-white rounded-2xl border-2 border-[#E2B544]/60 p-5 space-y-4 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-[15.5px] font-bold text-[#0B2A5B]">Add New User</h3>
                  <span className="text-[11.5px] font-semibold text-[#5B6474]">
                    Admin &amp; Manager roles
                  </span>
                </div>

                {userFormError && (
                  <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2 text-[12.5px] font-semibold text-[#C62828]">
                    {userFormError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                      Full Name *
                    </label>
                    <input aria-label="Full Name"
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="e.g. Yusuf Patel"
                      className="w-full h-10 px-3 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13.5px] text-[#0B2A5B] font-semibold focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                      User ID *
                    </label>
                    <input aria-label="User ID"
                      type="text"
                      value={newUserId}
                      onChange={(e) => setNewUserId(e.target.value)}
                      placeholder="e.g. manager2"
                      className="w-full h-10 px-3 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13.5px] text-[#0B2A5B] font-semibold focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                      Password *
                    </label>
                    <div className="relative flex items-center">
                      <input aria-label="Password"
                        type={showNewPassword ? "text" : "password"}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Min 6 characters"
                        className="w-full h-10 pl-3 pr-9 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13.5px] text-[#0B2A5B] font-semibold focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={showNewPassword ? "Hide password" : "Show password"}
                        className="absolute right-2.5 text-[#5B6474] hover:text-[#0B2A5B] cursor-pointer"
                      >
                        {showNewPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                      Role *
                    </label>
                    <select
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as SystemUser["role"])}
                      aria-label="User role"
                      className="w-full h-10 px-3 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13.5px] text-[#0B2A5B] font-bold focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                    >
                      {ROLE_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddUser(false)}
                    className="px-4 py-2 rounded-xl border border-[#EFE4CC] text-[13px] font-bold text-[#5B6474] cursor-pointer hover:bg-[#FAF7F2]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="interactive-btn px-5 py-2 rounded-xl bg-[#15803D] text-white text-[13px] font-bold cursor-pointer"
                  >
                    Save User
                  </button>
                </div>
              </form>
            )}

            {/* Users List (Admin, Name, Manager & Staff) */}
            <div className="space-y-3">
              {visibleUsers.length === 0 ? (
                <div className="bg-white rounded-2xl border border-[#EFE4CC] p-8 text-center text-[13.5px] text-[#5B6474]">
                  No users found for this role filter.
                </div>
              ) : (
                visibleUsers.map((u) => {
                  const isSoleAdmin = u.role === "Admin" && activeAdminsCount <= 1;
                  return (
                    <div
                      key={u.id}
                      className="interactive-row bg-white rounded-2xl border border-[#EFE4CC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-[#0B2A5B] text-[15.5px]">{u.name}</span>
                          <span
                            className={`text-[11.5px] font-bold px-2.5 py-0.5 rounded-full border ${ROLE_BADGE_STYLES[u.role]
                              }`}
                          >
                            {u.role}
                          </span>
                          {u.approvalStatus && u.approvalStatus !== "Approved" && (
                            <span
                              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${u.approvalStatus === "Pending"
                                ? "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]"
                                : "bg-[#FEF2F2] text-[#C62828] border-[#FECACA]"
                                }`}
                            >
                              {u.approvalStatus === "Pending" ? "Pending Admin Approval" : "Rejected"}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[#5B6474]">
                          <span>
                            User ID: <strong className="text-[#0B2A5B]">{u.userId}</strong>
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <KeyRound className="w-3.5 h-3.5 text-[#C9971C]" />
                            <span>Password:</span>
                            <strong className="notranslate text-[#0B2A5B]">••••••••</strong>
                          </span>
                          <span>Last login: {u.lastLogin}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {u.approvalStatus === "Pending" && (
                          <>
                            <button
                              type="button"
                              onClick={() => decideUserApproval(u.id, "Approved")}
                              style={{ minHeight: "44px" }}
                              className="interactive-btn px-3.5 py-2 rounded-xl bg-[#15803D] text-white text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => decideUserApproval(u.id, "Rejected")}
                              style={{ minHeight: "44px" }}
                              className="interactive-btn px-3.5 py-2 rounded-xl bg-white border border-red-200 text-[#C62828] text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditUserModal(u)}
                          style={{ minHeight: "44px" }}
                          className="interactive-btn px-3.5 py-2 rounded-xl bg-[#FAF5EB] border border-[#E2B544] text-[#0B2A5B] text-[12.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#F3E7CC]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleUserActive(u.id)}
                          style={{ minHeight: "44px" }}
                          className={`interactive-btn px-3.5 py-2 rounded-xl text-[12.5px] font-bold cursor-pointer ${u.active
                            ? "bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0]"
                            : "bg-[#FEE2E2] text-[#C62828] border border-[#FECACA]"
                            }`}
                        >
                          {u.active ? "Active" : "Disabled"}
                        </button>

                        <button
                          type="button"
                          disabled={isSoleAdmin}
                          title={
                            isSoleAdmin
                              ? "At least one Admin account is required"
                              : `Remove ${u.name}`
                          }
                          onClick={() => setPendingDeleteUser(u)}
                          style={{ minHeight: "44px" }}
                          className="interactive-btn px-3.5 py-2 rounded-xl bg-white border border-red-200 text-[#C62828] text-[12.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-red-50 disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Roles & Permissions Grid (Design Spec 4.22) */}
            <div className="bg-white rounded-2xl border border-[#EFE4CC] p-5 space-y-3 shadow-2xs">
              <div>
                <h2 className="text-[16px] font-bold text-[#0B2A5B]">
                  Roles &amp; Permissions Matrix
                </h2>
                <p className="text-[12.5px] text-[#5B6474]">
                  Admin holds full authority across all modules. Toggle View (V), Create (C), or Edit (E) access per role — changes save immediately and enforce across navigation, pages, and API actions.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[12.5px]">
                  <thead>
                    <tr className="border-b border-[#EFE4CC] text-[#5B6474] uppercase text-[11px]">
                      <th className="py-2 pr-3 font-bold">Module</th>
                      {ROLE_OPTIONS.map((r) => (
                        <th key={r} className="py-2 px-3 font-bold text-center">
                          {r}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F5EFE0]">
                    {PERMISSION_MODULES.map((mod) => (
                      <tr key={mod}>
                        <td className="py-2.5 pr-3 font-semibold text-[#0B2A5B] whitespace-nowrap">
                          {mod}
                        </td>
                        {ROLE_OPTIONS.map((r) => {
                          const perm = rolePermissions.find(
                            (p) => p.role === r && p.module === mod
                          );
                          const isLockedAdmin = r === "Admin";
                          return (
                            <td key={r} className="py-2 px-2 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                {(["canView", "canCreate", "canEdit"] as const).map((field) => {
                                  const shortLabel =
                                    field === "canView" ? "V" : field === "canCreate" ? "C" : "E";
                                  const checked = isLockedAdmin
                                    ? field === "canView" || mod !== "Audit Logs"
                                    : Boolean(perm?.[field]);
                                  return (
                                    <label
                                      key={field}
                                      title={`${r} · ${mod} · ${field.replace("can", "")}`}
                                      className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#5B6474] cursor-pointer"
                                    >
                                      <input
                                        type="checkbox"
                                        disabled={isLockedAdmin}
                                        checked={checked}
                                        onChange={(e) =>
                                          updateRolePermission(r, mod, field, e.target.checked)
                                        }
                                        className="w-3.5 h-3.5 accent-[#0B2A5B] disabled:opacity-60"
                                      />
                                      <span>{shortLabel}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === "audit" && (() => {
          const q = auditSearch.trim().toLowerCase();
          const isAuthLog = (log: (typeof auditLogs)[number]) =>
            log.action.startsWith("Signed in") ||
            log.action.startsWith("Signed out") ||
            log.action.startsWith("Auto-logged out") ||
            log.action.startsWith("Session expired") ||
            log.action.startsWith("Session closed");
          const authLogs = auditLogs.filter(isAuthLog);
          const loginCount = authLogs.filter((l) => l.action.startsWith("Signed in")).length;
          const logoutCount = authLogs.filter((l) => !l.action.startsWith("Signed in")).length;

          const filteredLogs = auditLogs.filter((log) => {
            if (auditModuleFilter === "Logins & Logouts") {
              if (!isAuthLog(log)) return false;
            } else if (auditModuleFilter !== "All" && log.module !== auditModuleFilter) {
              return false;
            }
            if (!q) return true;
            return (
              log.action.toLowerCase().includes(q) ||
              log.detail.toLowerCase().includes(q) ||
              log.userLabel.toLowerCase().includes(q)
            );
          });

          const exportAuditCsv = () => {
            const rows = [
              ["Time", "User", "Module", "Action", "Detail"],
              ...filteredLogs.map((l) => [l.timeLabel, l.userLabel, l.module, l.action, l.detail]),
            ];
            const csv = rows
              .map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
              .join("\n");
            const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = "community-centre-audit-logs.csv";
            link.click();
            URL.revokeObjectURL(url);
          };

          const resolveRecordHref = (log: (typeof auditLogs)[number]): string | null => {
            const combined = `${log.action} ${log.detail}`;
            const bkMatch = combined.match(/#(\d{3,6})/);
            if (bkMatch) return `/bookings/${bkMatch[1]}`;
            if (/MC-\d{4}-\d+/i.test(combined) || log.module === "Maintenance") return "/maintenance";
            if (log.module === "Approval") return "/approvals";
            if (log.module === "User") return "/users";
            if (log.module === "Attendance") return "/attendance";
            if (log.module === "Settings") return "/settings";
            return null;
          };

          return (
            <div className="space-y-3.5">
              {/* Login / Logout Summary Strip */}
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <div className="bg-white rounded-xl sm:rounded-2xl border border-[#EFE4CC] p-2.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <div className="text-[10.5px] sm:text-[11.5px] font-semibold text-[#5B6474]">Sign-Ins</div>
                    <div className="text-[18px] sm:text-[22px] font-extrabold text-[#15803D]">{loginCount}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAuditModuleFilter("Logins & Logouts")}
                    className="tap text-[11px] font-bold text-[#0B2A5B] hover:text-[#C9971C] cursor-pointer text-left"
                  >
                    Filter →
                  </button>
                </div>
                <div className="bg-white rounded-xl sm:rounded-2xl border border-[#EFE4CC] p-2.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <div className="text-[10.5px] sm:text-[11.5px] font-semibold text-[#5B6474]">Sign-Outs</div>
                    <div className="text-[18px] sm:text-[22px] font-extrabold text-[#8A6200]">{logoutCount}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAuditModuleFilter("Logins & Logouts")}
                    className="tap text-[11px] font-bold text-[#0B2A5B] hover:text-[#C9971C] cursor-pointer text-left"
                  >
                    Filter →
                  </button>
                </div>
                <div className="bg-white rounded-xl sm:rounded-2xl border border-[#EFE4CC] p-2.5 sm:p-4">
                  <div className="text-[10.5px] sm:text-[11.5px] font-semibold text-[#5B6474]">Last Auth</div>
                  <div className="text-[11.5px] sm:text-[13px] font-bold text-[#0B2A5B] truncate mt-0.5">
                    {authLogs[0]
                      ? `${authLogs[0].timeLabel}`
                      : "None"}
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#EFE4CC] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-[#5B6474] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Search activity, user, or booking #..."
                    className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13px]"
                  />
                </div>
                <button
                  type="button"
                  onClick={exportAuditCsv}
                  className="h-9 px-3.5 rounded-xl bg-[#0B2A5B] text-white text-[12.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#E2B544]" />
                  <span>Export CSV</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    "All",
                    "Logins & Logouts",
                    "Booking",
                    "Payment",
                    "Maintenance",
                    "Approval",
                    "User",
                    "Attendance",
                    "Settings",
                  ] as const
                ).map((mod) => (
                  <button
                    key={mod}
                    type="button"
                    onClick={() => setAuditModuleFilter(mod)}
                    className={`px-3 py-1 rounded-full text-[12px] font-bold border cursor-pointer ${auditModuleFilter === mod
                      ? "bg-[#0B2A5B] text-white border-[#0B2A5B]"
                      : "bg-white text-[#14213D] border-[#EFE4CC] hover:border-[#E2B544]"
                      }`}
                  >
                    {mod}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5">
                {filteredLogs.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-[#EFE4CC] p-6 text-center text-[13px] text-[#5B6474]">
                    No activity logs match this filter.
                  </div>
                ) : (
                  filteredLogs.map((log) => {
                    const href = resolveRecordHref(log);
                    return (
                      <div
                        key={log.id}
                        className="interactive-row bg-white rounded-2xl border border-[#EFE4CC] p-4 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#FAF5EB] border border-[#EFE4CC] text-[#0B2A5B]">
                              {log.module}
                            </span>
                            <span className="font-bold text-[#0B2A5B] text-[14px]">
                              {log.action}
                            </span>
                          </div>
                          <div className="text-[13px] text-[#5B6474]">{log.detail}</div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          {href && (
                            <Link
                              href={href}
                              className="tap text-[12px] font-bold text-[#0B2A5B] hover:text-[#C9971C] inline-flex items-center gap-1"
                            >
                              <span>Open</span>
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                          )}
                          <div className="text-right text-[12px] text-[#6B6560]">
                            <div className="font-semibold text-[#0B2A5B]">{log.userLabel}</div>
                            <div>{log.timeLabel}</div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Edit User & Password Dialog */}
      {editingUser && typeof document !== "undefined" && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-user-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <form
            onSubmit={handleSaveEditUser}
            className="w-full max-w-md rounded-2xl bg-white border border-[#EFE4CC] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="edit-user-dialog-title" className="text-[17px] font-bold text-[#0B2A5B]">
                  Edit User &amp; Password
                </h2>
                <p className="text-[12.5px] text-[#5B6474] mt-0.5">
                  Update profile details, role, active access, or password.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                aria-label="Close dialog"
                className="p-1.5 rounded-lg text-[#5B6474] hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editUserError && (
              <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2 text-[12.5px] font-semibold text-[#C62828]">
                {editUserError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                  Full Name *
                </label>
                <input aria-label="Full Name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13.5px] text-[#0B2A5B] font-semibold focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                    User ID *
                  </label>
                  <input aria-label="User ID"
                    type="text"
                    value={editUserId}
                    onChange={(e) => setEditUserId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13.5px] text-[#0B2A5B] font-semibold focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                    Role *
                  </label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as SystemUser["role"])}
                    aria-label="Edit user role"
                    className="w-full h-10 px-3 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13.5px] text-[#0B2A5B] font-bold focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#5B6474] mb-1">
                  Password
                </label>
                <div className="relative flex items-center">
                  <input aria-label="Password"
                    type={showEditPassword ? "text" : "password"}
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="Enter new password (min 6 chars)"
                    className="w-full h-10 pl-3 pr-9 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] text-[13.5px] text-[#0B2A5B] font-semibold focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditPassword((prev) => !prev)}
                    aria-label={showEditPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 text-[#5B6474] hover:text-[#0B2A5B] cursor-pointer"
                  >
                    {showEditPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl bg-[#FAF7F2] border border-[#EFE4CC] px-3.5 py-2.5 cursor-pointer">
                <span className="text-[13px] font-semibold text-[#0B2A5B]">Account Active</span>
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                  className="w-4 h-4 accent-[#0B2A5B]"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 rounded-xl border border-[#EFE4CC] text-[13.5px] font-bold text-[#0B2A5B] cursor-pointer hover:bg-[#FAF7F2]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0B2A5B] text-white text-[13.5px] font-bold cursor-pointer hover:bg-[#071D44]"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* Confirm Remove User Dialog */}
      {pendingDeleteUser && typeof document !== "undefined" && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-user-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#EFE4CC] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="remove-user-dialog-title" className="text-[17px] font-bold text-[#0B2A5B]">
                  Remove User Account?
                </h2>
                <p className="text-[13px] text-[#5B6474] mt-1">
                  <strong>{pendingDeleteUser.name}</strong> ({pendingDeleteUser.role} ·{" "}
                  {pendingDeleteUser.userId}) will be removed from the system users list.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingDeleteUser(null)}
                aria-label="Close dialog"
                className="p-1.5 rounded-lg text-[#5B6474] hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setPendingDeleteUser(null)}
                className="px-4 py-2 rounded-xl border border-[#EFE4CC] text-[13.5px] font-bold text-[#0B2A5B] cursor-pointer hover:bg-[#FAF7F2]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  removeUser(pendingDeleteUser.id);
                  setPendingDeleteUser(null);
                }}
                className="px-4 py-2 rounded-xl bg-[#C62828] text-white text-[13.5px] font-bold cursor-pointer hover:bg-red-700"
              >
                Remove User
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </PageShell>
  );
}
