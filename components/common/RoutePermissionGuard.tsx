"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { useDashboard } from "@/lib/context/DashboardContext";

type PermAction = "canView" | "canCreate" | "canEdit" | "canApprove";

interface RoutePermissionRule {
  prefix: string;
  module: string;
  action?: PermAction;
}

const ROUTE_PERMISSION_RULES: RoutePermissionRule[] = [
  { prefix: "/bookings/new", module: "Bookings", action: "canCreate" },
  { prefix: "/bookings", module: "Bookings", action: "canView" },
  { prefix: "/calendar", module: "Calendar", action: "canView" },
  { prefix: "/customers", module: "Customers", action: "canView" },
  { prefix: "/applicants", module: "Customers", action: "canView" },
  { prefix: "/payments", module: "Payments", action: "canView" },
  { prefix: "/expenses", module: "Expenses", action: "canView" },
  { prefix: "/deposits", module: "Deposit Refunds", action: "canView" },
  { prefix: "/invoices", module: "Invoices & Receipts", action: "canView" },
  { prefix: "/receipts", module: "Invoices & Receipts", action: "canView" },
  { prefix: "/maintenance/new", module: "Maintenance", action: "canCreate" },
  { prefix: "/maintenance", module: "Maintenance", action: "canView" },
  { prefix: "/inspections", module: "Inspections", action: "canView" },
  { prefix: "/attendance", module: "Attendance", action: "canView" },
  { prefix: "/analytics", module: "Analytics", action: "canView" },
  { prefix: "/reports", module: "Reports", action: "canView" },
  { prefix: "/approvals", module: "Approvals", action: "canView" },
  { prefix: "/settings/users", module: "Users", action: "canView" },
  { prefix: "/users", module: "Users", action: "canView" },
  { prefix: "/settings", module: "Settings", action: "canView" },
  { prefix: "/audit-logs", module: "Audit Logs", action: "canView" },
  { prefix: "/notifications", module: "Notifications", action: "canView" },
  { prefix: "/search", module: "Search", action: "canView" },
  { prefix: "/dashboard", module: "Dashboard", action: "canView" },
];

export default function RoutePermissionGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname() || "/";
  const { hasPermission, isHydrated, systemRole } = useDashboard();

  const rule = ROUTE_PERMISSION_RULES.find(
    (r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`)
  );

  if (!rule || systemRole === "admin" || !isHydrated) {
    return <>{children}</>;
  }

  const allowed = hasPermission(rule.module, rule.action || "canView");
  if (allowed) {
    return <>{children}</>;
  }

  const fallbackHref = hasPermission("Dashboard", "canView") ? "/dashboard" : "/help";

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white rounded-2xl border border-[#EFE4CC] shadow-sm p-6 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 text-red-600 mx-auto flex items-center justify-center">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="text-[18px] font-bold text-[#0B2A5B]">Access Restricted</h1>
        <p className="text-[13.5px] text-[#5B6474] leading-relaxed">
          Your role does not currently have permission to{" "}
          {rule.action === "canCreate" ? "create in" : "view"}{" "}
          <span className="font-semibold text-[#0B2A5B]">{rule.module}</span>. Contact Admin to
          enable access in Roles &amp; Permissions.
        </p>
        <div className="pt-2">
          <Link
            href={fallbackHref}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B2A5B] text-white text-[13px] font-bold hover:bg-[#071D44]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to {fallbackHref === "/dashboard" ? "Dashboard" : "Help"}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
