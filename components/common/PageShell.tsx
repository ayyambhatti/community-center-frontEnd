"use client";

import React, { ReactNode } from "react";
import Link from "next/link";
import { AlertCircle, Bell, Loader2, X } from "lucide-react";
import { useDashboard } from "@/lib/context/DashboardContext";
import PushPromptBanner from "@/components/common/PushPromptBanner";

interface PageShellProps {
  title?: string;
  subtitle?: string;
  rightSlot?: ReactNode;
  children: ReactNode;
  hideHeader?: boolean;
}

export default function PageShell({
  title,
  subtitle,
  rightSlot,
  children,
  hideHeader = false,
}: PageShellProps) {
  const { writeError, clearWriteError, liveAlertBanner, dismissLiveAlert, isHydrated } =
    useDashboard();
  return (
    <div
      style={{
        backgroundColor: "#FAF5EB",
        backgroundImage: "linear-gradient(180deg, #FAF5EB 0%, #F7F0E3 55%, #FAF5EB 100%)",
      }}
      className="relative w-full min-h-[calc(100dvh-58px)] overflow-x-clip px-3 pt-3 pb-6 sm:px-6 sm:pt-5 sm:pb-10 lg:px-10 lg:py-8 print:p-0 print:min-h-0 print:bg-none"
    >
      {liveAlertBanner && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed top-16 right-3 sm:right-5 z-50 max-w-sm w-[calc(100vw-24px)] bg-[#0B2A5B] text-white rounded-2xl border border-[#E2B544] shadow-2xl p-3.5 flex items-start gap-3 animate-fade-up"
        >
          <div className="w-8 h-8 rounded-xl bg-[#E2B544] text-[#041535] flex items-center justify-center shrink-0 mt-0.5">
            <Bell className="w-4 h-4" />
          </div>
          <Link
            href={liveAlertBanner.href || "/notifications"}
            onClick={dismissLiveAlert}
            className="min-w-0 flex-1"
          >
            <div className="text-[13px] font-extrabold text-[#F7E6A9] truncate">
              {liveAlertBanner.title}
            </div>
            <div className="text-[12px] text-white/90 line-clamp-2 mt-0.5">
              {liveAlertBanner.detail}
            </div>
          </Link>
          <button
            type="button"
            onClick={dismissLiveAlert}
            aria-label="Dismiss notification"
            className="p-1 rounded-lg text-white/75 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {!isHydrated && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-[58px] inset-x-0 z-40 pointer-events-none flex justify-center"
        >
          <div className="mt-2 px-3.5 py-1.5 rounded-full bg-[#0B2A5B] text-white text-[12px] font-semibold shadow-md inline-flex items-center gap-2 border border-[#E2B544]/50">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E2B544]" />
            <span>Syncing latest data...</span>
          </div>
        </div>
      )}
      {/* Subtle Flowing Golden Waves Backdrop */}
      <div className="no-print absolute inset-0 w-full h-full pointer-events-none z-0 overflow-hidden">
        <svg
          viewBox="0 0 1440 900"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full object-cover opacity-75"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="shellWaveGold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#C9971C" />
              <stop offset="50%" stopColor="#E2B544" />
              <stop offset="100%" stopColor="#C9971C" />
            </linearGradient>
          </defs>
          <path
            d="M900,0 C1100,85 1290,210 1440,340"
            stroke="url(#shellWaveGold)"
            strokeWidth="2.5"
            strokeOpacity="0.28"
            fill="none"
          />
          <path
            d="M980,0 C1160,95 1330,215 1440,310"
            stroke="#DEC797"
            strokeWidth="1.5"
            strokeOpacity="0.35"
            fill="none"
          />
          <path
            d="M-30,680 C280,620 620,760 1020,690 C1240,650 1370,710 1460,695"
            stroke="url(#shellWaveGold)"
            strokeWidth="2"
            strokeOpacity="0.2"
            fill="none"
          />
        </svg>
      </div>

      <div className="relative z-10 max-w-[1160px] mx-auto flex flex-col gap-3 sm:gap-5">
        <PushPromptBanner />
        {writeError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-[#C62828] text-[13px] font-semibold flex items-center justify-between gap-3 shadow-xs"
          >
            <span className="inline-flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{writeError}</span>
            </span>
            <button
              type="button"
              onClick={clearWriteError}
              aria-label="Dismiss error"
              className="w-7 h-7 rounded-full hover:bg-red-100 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {!hideHeader && title && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-up">
            <div>
              <h1
                style={{
                  color: "#0B2A5B",
                  fontSize: "clamp(20px, 2.5vw, 24px)",
                  fontWeight: 700,
                }}
                className="tracking-tight leading-snug"
              >
                {title}
              </h1>
              {subtitle && (
                <p style={{ color: "#5B6474", fontSize: "13.5px" }} className="mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>
            {rightSlot && <div className="shrink-0">{rightSlot}</div>}
          </div>
        )}

        {children}
      </div>
    </div>
  );
}

