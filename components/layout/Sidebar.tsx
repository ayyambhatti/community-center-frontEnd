"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Bell,
  CalendarDays,
  Calendar,
  CreditCard,
  Receipt,
  RotateCcw,
  Wrench,
  ClipboardCheck,
  UserCheck,
  Users,
  Settings,
  CheckSquare,
  HelpCircle,
  LogOut,
  ChevronRight,
  Search,
  BarChart3,
  FileSpreadsheet,
  History,
  Wallet,
} from "lucide-react";
import { useDashboard } from "@/lib/context/DashboardContext";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  badge?: "actionCount" | "pendingApprovals" | "fixedYellow";
  permissionModule?: string;
}

const MAIN_NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, permissionModule: "Dashboard" },
  { label: "Search", href: "/search", icon: Search, permissionModule: "Search" },
  { label: "Notifications", href: "/notifications", icon: Bell, badge: "actionCount", permissionModule: "Notifications" },
  { label: "Bookings", href: "/bookings", icon: CalendarDays, permissionModule: "Bookings" },
  { label: "Calendar", href: "/calendar", icon: Calendar, permissionModule: "Calendar" },
  { label: "Customers", href: "/customers", icon: Users, permissionModule: "Customers" },
  { label: "Payments", href: "/payments", icon: CreditCard, permissionModule: "Payments" },
  { label: "Expenses", href: "/expenses", icon: Wallet, permissionModule: "Expenses" },
  { label: "Deposit Refunds", href: "/deposits/1045", icon: RotateCcw, permissionModule: "Deposit Refunds" },
  { label: "Invoices & Receipts", href: "/invoices/1048", icon: Receipt, permissionModule: "Invoices & Receipts" },
  { label: "Maintenance", href: "/maintenance", icon: Wrench, permissionModule: "Maintenance" },
  { label: "Inspections", href: "/inspections", icon: ClipboardCheck, permissionModule: "Inspections" },
  { label: "Attendance", href: "/attendance", icon: UserCheck, permissionModule: "Attendance" },
];

const ADMIN_NAV_ITEMS: NavItem[] = [
  { label: "Approvals", href: "/approvals", icon: CheckSquare, badge: "pendingApprovals", permissionModule: "Approvals" },
  { label: "Analytics", href: "/analytics", icon: BarChart3, permissionModule: "Analytics" },
  { label: "Reports", href: "/reports", icon: FileSpreadsheet, permissionModule: "Reports" },
  { label: "Users", href: "/users", icon: Users, permissionModule: "Users" },
  { label: "Audit Logs", href: "/audit-logs", icon: History, permissionModule: "Audit Logs" },
  { label: "Settings", href: "/settings", icon: Settings, permissionModule: "Settings" },
  { label: "Help & Guide", href: "/help", icon: HelpCircle },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { role, hasPermission, actionCount, unreadAlertCount, approvals } = useDashboard();
  const visibleMainItems = MAIN_NAV_ITEMS.filter(
    (item) => !item.permissionModule || hasPermission(item.permissionModule, "canView")
  );
  const visibleAdminItems = ADMIN_NAV_ITEMS.filter(
    (item) => !item.permissionModule || hasPermission(item.permissionModule, "canView")
  );
  const notifBadgeCount = role === "admin" ? unreadAlertCount : actionCount;
  const pendingApprovalCount = approvals.filter((a) => a.status === "Pending").length;
  const [hoveredHref, setHoveredHref] = useState<string | null>(null);
  const [isLogoutHovered, setIsLogoutHovered] = useState(false);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore error
    } finally {
      router.push("/login");
    }
  };

  const renderNavList = (items: NavItem[]) => {
    const filtered = items === MAIN_NAV_ITEMS ? visibleMainItems : visibleAdminItems;
    return (
      <ul className="space-y-0.5">
        {filtered.map((item) => {
          const Icon = item.icon;
          const basePrefix = `/${item.href.split("/").filter(Boolean)[0] || ""}`;
          const isActive =
            pathname === item.href ||
            (item.href !== "/dashboard" &&
              (pathname.startsWith(item.href) ||
                (basePrefix !== "/" && pathname.startsWith(basePrefix)) ||
                (basePrefix === "/invoices" && pathname.startsWith("/receipts"))));
          const isHovered = hoveredHref === item.href;

          let itemBg = "transparent";
          let itemBorder = "3.5px solid transparent";
          let itemColor = "rgba(255, 255, 255, 0.72)";
          let iconColor = "rgba(255, 255, 255, 0.65)";
          let itemWeight = 500;
          let itemTransform = "none";
          let itemShadow = "none";

          if (isActive) {
            itemBg =
              "linear-gradient(90deg, rgba(226, 181, 68, 0.28) 0%, rgba(11, 42, 91, 0.5) 100%)";
            itemBorder = "3.5px solid #E2B544";
            itemColor = "#FFFFFF";
            iconColor = "#E2B544";
            itemWeight = 700;
            itemShadow =
              "0 2px 10px rgba(0, 0, 0, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.12)";
          } else if (isHovered) {
            itemBg =
              "linear-gradient(90deg, rgba(226, 181, 68, 0.2) 0%, rgba(255, 255, 255, 0.06) 100%)";
            itemBorder = "3.5px solid #F6D062";
            itemColor = "#FFFFFF";
            iconColor = "#F6D062";
            itemWeight = 600;
            itemTransform = "translateX(5px)";
            itemShadow =
              "0 4px 14px rgba(0, 0, 0, 0.2), 0 0 12px rgba(226, 181, 68, 0.3)";
          }

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onMouseEnter={() => setHoveredHref(item.href)}
                onMouseLeave={() => setHoveredHref(null)}
                style={{
                  background: itemBg,
                  borderLeft: itemBorder,
                  color: itemColor,
                  fontWeight: itemWeight,
                  height: "34px",
                  borderRadius: "8px",
                  padding: "0 11px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  fontSize: "13px",
                  transform: itemTransform,
                  boxShadow: itemShadow,
                  transition: "all 0.18s cubic-bezier(0.16, 1, 0.3, 1)",
                  userSelect: "none",
                }}
                className="cursor-pointer group"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    style={{
                      color: iconColor,
                      transform: isHovered ? "scale(1.15)" : "scale(1)",
                      filter: isHovered
                        ? "drop-shadow(0 0 6px rgba(246, 208, 98, 0.55))"
                        : "none",
                      transition: "all 0.18s ease",
                    }}
                    className="shrink-0 flex items-center"
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="truncate">{item.label}</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {((item.badge === "actionCount" && notifBadgeCount > 0) ||
                    (item.badge === "pendingApprovals" && pendingApprovalCount > 0)) && (
                    <span
                      style={{
                        backgroundColor: "#DC2626",
                        color: "#FFFFFF",
                        boxShadow: "0 1px 3px rgba(220, 38, 38, 0.4)",
                      }}
                      className="h-[18px] min-w-[18px] px-1.5 rounded-full text-[10.5px] font-bold flex items-center justify-center"
                    >
                      {item.badge === "pendingApprovals" ? pendingApprovalCount : notifBadgeCount}
                    </span>
                  )}

                  {isHovered && !isActive && (
                    <ChevronRight className="w-3.5 h-3.5 text-[#F6D062] transition-transform duration-150 translate-x-0.5" />
                  )}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    /* Desktop Persistent Sidebar only — hidden completely on mobile/tablet (< 1024px) */
    <aside
      style={{
        background: "linear-gradient(180deg, #071C44 0%, #09265B 45%, #05183B 100%)",
        borderRight: "1px solid rgba(226, 181, 68, 0.25)",
      }}
      className="hidden lg:block w-[240px] shrink-0 h-dvh sticky top-0 z-30 shadow-xl no-print bg-[#071C44]"
      aria-label="Sidebar navigation"
    >
      <div className="flex flex-col justify-between h-full p-3 overflow-y-auto [scrollbar-width:thin] [scrollbar-color:rgba(226,181,68,0.35)_transparent]">
        <div>
          <div className="flex items-center gap-2.5 pb-2.5 border-b border-white/15">
            <Image
              src="/logo.png"
              alt="Valibhoy Community Centre logo"
              width={44}
              height={44}
              className="w-[42px] h-[42px] rounded-full object-contain shrink-0 ring-2 ring-[#E2B544] ring-offset-2 ring-offset-[#071C44] shadow-sm"
              priority
            />
            <div translate="no" className="notranslate flex flex-col justify-center min-w-0">
              <h1
                style={{ color: "#FFFFFF" }}
                className="text-[12px] font-bold leading-tight font-poppins"
              >
                Haji Mohamed Yunus Valibhoy Community Centre
              </h1>
              <p
                lang="gu"
                style={{ color: "#F5C444" }}
                className="notranslate text-[10px] font-bold leading-tight font-gujarati mt-0.5"
              >
                હાજી મોહમ્મદ યુનુસ વલીભોય કોમ્યુનિટી સેન્ટર
              </p>
            </div>
          </div>

          <nav className="mt-2.5" aria-label="Main Navigation">
            {renderNavList(MAIN_NAV_ITEMS)}

            {visibleAdminItems.length > 0 && (
              <div className="mt-3 pt-2.5 border-t border-white/15">
                <div
                  style={{ color: "#F5C444" }}
                  className="text-[10px] uppercase font-bold tracking-wider px-3 mb-1.5"
                >
                  {role === "admin" ? "Admin Area" : "Management & Help"}
                </div>
                {renderNavList(ADMIN_NAV_ITEMS)}
              </div>
            )}
          </nav>
        </div>

        <div className="pt-2.5 pb-2 mt-3 border-t border-white/15 shrink-0">
          <button
            type="button"
            onClick={handleLogout}
            onMouseEnter={() => setIsLogoutHovered(true)}
            onMouseLeave={() => setIsLogoutHovered(false)}
            style={{
              height: "38px",
              borderRadius: "8px",
              border: isLogoutHovered
                ? "1px solid rgba(248, 113, 113, 0.7)"
                : "1px solid rgba(255, 255, 255, 0.12)",
              backgroundColor: isLogoutHovered
                ? "rgba(220, 38, 38, 0.3)"
                : "rgba(255, 255, 255, 0.06)",
              color: isLogoutHovered ? "#FFFFFF" : "#FCA5A5",
              transform: isLogoutHovered ? "translateY(-1px)" : "none",
              boxShadow: isLogoutHovered
                ? "0 4px 12px rgba(220, 38, 38, 0.25)"
                : "none",
              transition: "all 0.18s ease",
            }}
            className="w-full flex items-center justify-center gap-2 text-[13px] font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
          >
            <LogOut
              className="w-3.5 h-3.5"
              style={{ color: isLogoutHovered ? "#FFFFFF" : "#FCA5A5" }}
            />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
