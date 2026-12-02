"use client";

import React, { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CalendarPlus,
  ListChecks,
  Wallet,
  Receipt,
  Wrench,
  UserCheck,
  Users,
  Bell,
  Settings,
  ChevronRight,
  LogOut,
  LayoutGrid,
  Sparkles,
  Plus,
  CheckSquare,
  CalendarDays,
} from "lucide-react";
import { useDashboard } from "@/lib/context/DashboardContext";
import PageShell from "@/components/common/PageShell";
import TabBar, { TabItem } from "@/components/common/TabBar";
import SummaryCards from "@/components/dashboard/SummaryCards";
import ActionList from "@/components/dashboard/ActionList";
import ComingUp from "@/components/dashboard/ComingUp";
import { getTodayISO, isDateInRange } from "@/lib/utils/bookings";

type DashTab = "tabs" | "overview" | "todo" | "upcoming";

interface TileTabConfig {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  cardBg: string;
  cardBorder: string;
  circleBg: string;
  labelColor: string;
  badgeCount?: number;
}

const emptySubscribe = () => () => {};

function getGreetingSnapshot() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function getTodayDateSnapshot() {
  return new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function DashboardPage() {
  const router = useRouter();
  const { role, userName: profileName, hasPermission, actionCount, bookings, expenses, tickets } =
    useDashboard();
  const canCreateBooking = hasPermission("Bookings", "canCreate");
  const [activeTab, setActiveTab] = useState<DashTab>("tabs");

  const greetingTime = useSyncExternalStore(
    emptySubscribe,
    getGreetingSnapshot,
    () => "Good afternoon"
  );
  const todayDateLabel = useSyncExternalStore(
    emptySubscribe,
    getTodayDateSnapshot,
    () => "Today"
  );

  const userName = (profileName || "").trim() || (role === "admin" ? "Admin" : "Manager");
  const todayISO = getTodayISO();
  const upcomingCount = bookings.filter(
    (b) =>
      b.status !== "Completed" &&
      b.status !== "Cancelled" &&
      (b.endDateISO || b.dateISO) >= todayISO
  ).length;

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore error
    } finally {
      router.push("/login");
    }
  };

  const navTabs: TabItem<DashTab>[] = [
    { id: "tabs", label: "Quick Tabs", icon: LayoutGrid },
    { id: "overview", label: "Overview", icon: Sparkles },
    { id: "todo", label: "To-Do", icon: CheckSquare, count: actionCount },
    { id: "upcoming", label: "Upcoming", icon: CalendarDays, count: upcomingCount },
  ];

  const tiles: TileTabConfig[] = (
    [
      ...(canCreateBooking
        ? [
            {
              label: "New Booking",
              href: "/bookings/new",
              icon: CalendarPlus,
              cardBg: "#EBF9EE",
              cardBorder: "#CBEBD2",
              circleBg: "#15803D",
              labelColor: "#14532D",
            },
          ]
        : []),
      ...(hasPermission("Bookings", "canView")
        ? [
            {
              label: "Bookings List",
              href: "/bookings",
              icon: ListChecks,
              cardBg: "#EAF3FF",
              cardBorder: "#C8DFFD",
              circleBg: "#1D6FE2",
              labelColor: "#1E3A8A",
            },
          ]
        : []),
      ...(hasPermission("Calendar", "canView")
        ? [
            {
              label: "Calendar",
              href: "/calendar",
              icon: Calendar,
              cardBg: "#FFF1E6",
              cardBorder: "#FED8BA",
              circleBg: "#F97316",
              labelColor: "#9A3412",
            },
          ]
        : []),
      ...(hasPermission("Payments", "canView")
        ? [
            {
              label: "Payments",
              href: "/payments",
              icon: Wallet,
              cardBg: "#E6F8F5",
              cardBorder: "#BEECE4",
              circleBg: "#0D9488",
              labelColor: "#134E4A",
            },
          ]
        : []),
      ...(hasPermission("Invoices & Receipts", "canView")
        ? [
            {
              label: "Invoices & Receipts",
              href: "/invoices/1048",
              icon: Receipt,
              cardBg: "#EEF0FF",
              cardBorder: "#D2D8FD",
              circleBg: "#4F46E5",
              labelColor: "#312E81",
            },
          ]
        : []),
      ...(hasPermission("Maintenance", "canView")
        ? [
            {
              label: "Maintenance",
              href: "/maintenance",
              icon: Wrench,
              cardBg: "#F3EEFF",
              cardBorder: "#DCD0FE",
              circleBg: "#7C3AED",
              labelColor: "#4C1D95",
            },
          ]
        : []),
      ...(hasPermission("Attendance", "canView")
        ? [
            {
              label: "Attendance",
              href: "/attendance",
              icon: UserCheck,
              cardBg: "#FEF5DD",
              cardBorder: "#F4DD9D",
              circleBg: "#D4940E",
              labelColor: "#78350F",
            },
          ]
        : []),
      ...(hasPermission("Users", "canView")
        ? [
            {
              label: "Users",
              href: "/users",
              icon: Users,
              cardBg: "#F3EEFF",
              cardBorder: "#DCD0FE",
              circleBg: "#7C3AED",
              labelColor: "#4C1D95",
            },
          ]
        : []),
      ...(hasPermission("Settings", "canView")
        ? [
            {
              label: "Settings",
              href: "/settings",
              icon: Settings,
              cardBg: "#EEF1F6",
              cardBorder: "#D2DBE8",
              circleBg: "#475569",
              labelColor: "#1E293B",
            },
          ]
        : []),
      ...(role !== "admin" && hasPermission("Notifications", "canView")
        ? [
            {
              label: "To-Do List",
              href: "/notifications",
              icon: Bell,
              cardBg: "#EEF1F6",
              cardBorder: "#D2DBE8",
              circleBg: "#475569",
              labelColor: "#1E293B",
              badgeCount: actionCount,
            },
          ]
        : []),
    ] as TileTabConfig[]
  );

  const heroBanner = (
    <section
      aria-label="Welcome and Actions"
      style={{
        background: "linear-gradient(135deg, #031330 0%, #06204E 46%, #0B2A5B 100%)",
        border: "1.5px solid rgba(226, 181, 68, 0.45)",
        borderRadius: "20px",
        boxShadow:
          "0 22px 50px -10px rgba(11, 42, 91, 0.28), 0 6px 20px rgba(226, 181, 68, 0.16)",
        position: "relative",
      }}
      className="overflow-hidden select-none animate-fade-up p-4 sm:p-7 lg:px-10 lg:py-8"
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(circle at 10% 100%, rgba(30, 64, 175, 0.4) 0%, transparent 70%)",
          pointerEvents: "none",
        }}
      />

      {/* Flowing Multi-Ribbon Gold Waves */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: "75px",
          pointerEvents: "none",
          zIndex: 0,
          overflow: "hidden",
        }}
      >
        <svg
          viewBox="0 0 1200 75"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full object-cover"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="heroGoldRibbon" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#C9971C" />
              <stop offset="18%" stopColor="#F7E6A9" />
              <stop offset="48%" stopColor="#E2B544" />
              <stop offset="78%" stopColor="#FFF2BF" />
              <stop offset="100%" stopColor="#8A6510" />
            </linearGradient>
            <linearGradient id="heroGoldHighlight" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FFF9E3" />
              <stop offset="50%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#FFE79A" />
            </linearGradient>
          </defs>
          <path
            d="M-40,48 C200,32 465,65 760,42 C980,26 1140,55 1240,38"
            stroke="#E2B544"
            strokeWidth="2"
            strokeOpacity="0.25"
            fill="none"
          />
          <path
            d="M-40,55 C220,38 485,70 785,48 C1005,32 1155,62 1240,45"
            stroke="#DEC797"
            strokeWidth="2"
            strokeOpacity="0.38"
            fill="none"
          />
          <path
            d="M-40,64 C250,44 520,74 830,54 C1040,38 1175,68 1240,52"
            stroke="url(#heroGoldRibbon)"
            strokeWidth="6"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M-40,64 C250,44 520,74 830,54 C1040,38 1175,68 1240,52"
            stroke="url(#heroGoldHighlight)"
            strokeWidth="2"
            strokeOpacity="0.95"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M-40,70 C270,52 540,76 850,62 C1060,48 1185,73 1240,60"
            stroke="#E2B544"
            strokeWidth="2"
            strokeOpacity="0.4"
            fill="none"
          />
        </svg>
      </div>

      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-5">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 mb-1.5 sm:mb-3 flex-wrap">
            <span
              style={{
                backgroundColor: "rgba(16, 185, 129, 0.18)",
                border: "1px solid rgba(52, 211, 153, 0.55)",
                color: "#A7F3D0",
                fontSize: "11px",
                fontWeight: 600,
                padding: "3px 10px",
                borderRadius: "9999px",
              }}
              className="inline-flex items-center gap-1.5"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_#34D399]" />
              <span>Hall Operational</span>
            </span>
            <span style={{ color: "rgba(226, 181, 68, 0.5)", fontSize: "12px" }} className="hidden sm:inline">•</span>
            <span
              style={{ color: "#F6EFE2", fontSize: "13px", fontWeight: 500 }}
              className="hidden sm:inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#E2B544]" />
              <span>Dhari, Gujarat</span>
            </span>
            <span style={{ color: "rgba(226, 181, 68, 0.5)", fontSize: "12px" }}>•</span>
            <span
              style={{ color: "#F7E6A9", fontSize: "12px", fontWeight: 600 }}
              className="inline-flex items-center gap-1"
            >
              <Calendar className="w-3 h-3 text-[#E2B544]" />
              <span>{todayDateLabel}</span>
            </span>
          </div>

          <h1
            style={{
              color: "#FFFFFF",
              fontSize: "clamp(20px, 4vw, 30px)",
              fontWeight: 700,
            }}
            className="leading-tight"
          >
            {greetingTime}, <span style={{ color: "#F7E6A9" }}>{userName}</span>
          </h1>

          <p
            style={{ color: "rgba(255, 255, 255, 0.88)", fontSize: "13.5px", lineHeight: 1.5 }}
            className="hidden sm:block mt-2 max-w-xl"
          >
            Overview of community hall bookings, collections, and pending actions today.
          </p>
        </div>

        {canCreateBooking && (
          <div className="shrink-0 w-full sm:w-auto">
            <Link
              href="/bookings/new"
              style={{
                height: "40px",
                padding: "0 20px",
                background: "linear-gradient(135deg, #F7E6A9 0%, #E2B544 50%, #C9971C 100%)",
                border: "1px solid #FFE79A",
                color: "#041535",
                borderRadius: "12px",
                fontSize: "13.5px",
                fontWeight: 700,
                boxShadow: "0 4px 16px rgba(201, 151, 28, 0.45)",
              }}
              className="interactive-btn inline-flex items-center justify-center gap-2 whitespace-nowrap w-full sm:w-auto"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>New Booking</span>
            </Link>
          </div>
        )}
      </div>
    </section>
  );

  return (
    <PageShell hideHeader>
      <div className="max-w-[1120px] mx-auto w-full flex flex-col gap-5">
        {/* Clean Top Switcher Tabs */}
        <TabBar
          tabs={navTabs}
          activeTab={activeTab}
          onChange={setActiveTab}
          ariaLabel="Dashboard tabs"
        />

        {/* Tab Content with Smooth Animation */}
        <div key={activeTab} className="animate-tab-enter">
          {activeTab === "tabs" && (
            <div className="max-w-[920px] mx-auto flex flex-col gap-3 sm:gap-5">
              {heroBanner}

              {/* Pastel Colored Icon Tile Tabs */}
              <section
                aria-label="Quick Menu Tabs"
                className="grid grid-cols-3 gap-2 sm:gap-5"
              >
                {tiles.map((tile, idx) => {
                  const Icon = tile.icon;
                  return (
                    <Link
                      key={tile.href}
                      href={tile.href}
                      style={{
                        backgroundColor: tile.cardBg,
                        border: `1.5px solid ${tile.cardBorder}`,
                        textDecoration: "none",
                      }}
                      className={`tile-tab-card animate-fade-up stagger-${idx + 1} relative flex flex-col items-center justify-center gap-2 sm:gap-4 rounded-2xl sm:rounded-[20px] min-h-[94px] sm:min-h-[146px] p-2.5 sm:px-3.5 sm:py-5 group cursor-pointer select-none shadow-2xs`}
                    >
                      {typeof tile.badgeCount === "number" && tile.badgeCount > 0 && (
                        <span
                          style={{
                            backgroundColor: "#DC2626",
                            color: "#FFFFFF",
                          }}
                          className="absolute top-1.5 right-1.5 sm:top-3 sm:right-3 min-w-[20px] h-[20px] sm:min-w-[24px] sm:h-[24px] px-1 rounded-full text-[10.5px] sm:text-[11.5px] font-bold inline-flex items-center justify-center shadow-xs animate-pulse"
                        >
                          {tile.badgeCount}
                        </span>
                      )}

                      <div
                        style={{
                          borderRadius: "9999px",
                          backgroundColor: tile.circleBg,
                          color: "#FFFFFF",
                          boxShadow: "0 8px 18px -4px rgba(11, 42, 91, 0.2)",
                        }}
                        className="tile-tab-icon flex items-center justify-center w-10 h-10 sm:w-[58px] sm:h-[58px]"
                      >
                        <Icon className="w-5 h-5 sm:w-7 sm:h-7" />
                      </div>

                      <div
                        style={{ color: tile.labelColor, fontWeight: 700 }}
                        className="inline-flex items-center justify-center gap-0.5 text-center leading-tight text-[11.5px] sm:text-[15px]"
                      >
                        <span>{tile.label}</span>
                        <ChevronRight className="hidden sm:inline w-4 h-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
                      </div>
                    </Link>
                  );
                })}
              </section>

              {/* Mobile Logout */}
              <div className="lg:hidden pt-1 animate-fade-up stagger-9">
                <button
                  type="button"
                  onClick={handleLogout}
                  style={{
                    minHeight: "48px",
                    background: "linear-gradient(135deg, #071E47 0%, #0B2A5B 100%)",
                    color: "#FFFFFF",
                    borderRadius: "14px",
                  }}
                  className="interactive-btn w-full text-[15px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === "overview" && (() => {
            const todayISO = getTodayISO();
            const groundBooked = bookings.some(
              (b) =>
                b.status !== "Cancelled" &&
                isDateInRange(todayISO, b.dateISO, b.endDateISO)
            );
            const firstBooked = bookings.some(
              (b) =>
                b.status !== "Cancelled" &&
                b.hall === "Ground + First Floor" &&
                isDateInRange(todayISO, b.dateISO, b.endDateISO)
            );
            const groundMaint = tickets.some(
              (t) =>
                t.blockHall &&
                (t.status === "Approved" || t.status === "In Progress") &&
                t.blockDateISO === todayISO &&
                t.location.toLowerCase().includes("ground")
            );
            const firstMaint = tickets.some(
              (t) =>
                t.blockHall &&
                (t.status === "Approved" || t.status === "In Progress") &&
                t.blockDateISO === todayISO &&
                t.location.toLowerCase().includes("first")
            );

            const todayDate = new Date(todayISO);
            const months: Array<{ key: string; label: string; revenue: number }> = [];
            for (let i = 5; i >= 0; i--) {
              const d = new Date(todayDate.getFullYear(), todayDate.getMonth() - i, 1);
              months.push({
                key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
                label: d.toLocaleDateString("en-IN", { month: "short" }),
                revenue: 0,
              });
            }
            const monthMap = new Map(months.map((m) => [m.key, m]));
            for (const b of bookings) {
              if (b.status === "Cancelled" || !b.dateISO) continue;
              const bucket = monthMap.get(b.dateISO.slice(0, 7));
              if (bucket) bucket.revenue += b.paid || 0;
            }
            const maxRev = Math.max(1000, ...months.map((m) => m.revenue));
            const totalExp = expenses.reduce((s, e) => s + e.amount, 0);

            return (
              <div className="space-y-6">
                {heroBanner}

                {/* Three Executive Summary Cards */}
                <SummaryCards onOpenTodoTab={() => setActiveTab("todo")} />

                {/* Live 6-Month Collections & Venue Status */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-7 bg-white rounded-2xl border border-[#EFE4CC] p-5 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-bold text-[#0B2A5B] text-[15px]">
                          6-Month Collections Trend
                        </h3>
                        <p className="text-[12px] text-[#5B6474]">
                          Live booking payments · Total Expenses ₹{totalExp.toLocaleString("en-IN")}
                        </p>
                      </div>
                      {role === "admin" && (
                        <Link
                          href="/analytics"
                          className="text-[12px] font-bold text-[#0B2A5B] hover:text-[#C9971C]"
                        >
                          Full Analytics →
                        </Link>
                      )}
                    </div>
                    <div className="h-36 flex items-end gap-2.5 pt-2 border-b border-[#EFE4CC] pb-1.5">
                      {months.map((m) => {
                        const h = Math.max(6, Math.round((m.revenue / maxRev) * 105));
                        return (
                          <div key={m.key} className="flex-1 flex flex-col items-center gap-1">
                            <div
                              title={`₹${m.revenue.toLocaleString("en-IN")}`}
                              style={{ height: `${m.revenue > 0 ? h : 6}px` }}
                              className="w-7 sm:w-9 rounded-t-md bg-gradient-to-t from-[#0B2A5B] to-[#1E4A8F]"
                            />
                            <span className="text-[11px] font-bold text-[#5B6474]">{m.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="lg:col-span-5 bg-white rounded-2xl border border-[#EFE4CC] p-5 shadow-2xs space-y-3">
                    <h3 className="font-bold text-[#0B2A5B] text-[15px]">Live Venue Status (Today)</h3>
                    <div className="space-y-2.5">
                      <div className="rounded-xl bg-[#FAF7F2] border border-[#EFE4CC] px-4 py-3 flex items-center justify-between">
                        <div>
                          <div className="font-bold text-[#0B2A5B] text-[13.5px]">Ground Floor Hall</div>
                          <div className="text-[11.5px] text-[#5B6474]">Main Hall &amp; Dining</div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11.5px] font-bold ${
                            groundMaint
                              ? "bg-[#F5F3FF] text-[#6D28D9]"
                              : groundBooked
                                ? "bg-[#FEF2F2] text-[#C62828]"
                                : "bg-[#ECFDF5] text-[#15803D]"
                          }`}
                        >
                          {groundMaint ? "Maintenance" : groundBooked ? "Booked Today" : "Available"}
                        </span>
                      </div>

                      <div className="rounded-xl bg-[#FAF7F2] border border-[#EFE4CC] px-4 py-3 flex items-center justify-between">
                        <div>
                          <div className="font-bold text-[#0B2A5B] text-[13.5px]">First Floor Hall</div>
                          <div className="text-[11.5px] text-[#5B6474]">Upper Banquet &amp; Rooms</div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11.5px] font-bold ${
                            firstMaint
                              ? "bg-[#F5F3FF] text-[#6D28D9]"
                              : firstBooked
                                ? "bg-[#FEF2F2] text-[#C62828]"
                                : "bg-[#ECFDF5] text-[#15803D]"
                          }`}
                        >
                          {firstMaint ? "Maintenance" : firstBooked ? "Booked Today" : "Available"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {activeTab === "todo" && <ActionList />}

          {activeTab === "upcoming" && <ComingUp />}
        </div>
      </div>
    </PageShell>
  );
}
