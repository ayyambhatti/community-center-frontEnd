"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  CalendarPlus,
  CheckSquare,
  ChevronRight,
  ClipboardCheck,
  FileSpreadsheet,
  HelpCircle,
  History,
  LogOut,
  Receipt,
  RotateCcw,
  Search,
  Settings,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import { useDashboard } from "@/lib/context/DashboardContext";
import PageShell from "@/components/common/PageShell";

interface MenuLink {
  label: string;
  subtitle: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  permissionModule: string;
  requiredAction?: "canView" | "canCreate" | "canEdit";
}

export default function MoreMenuPage() {
  const router = useRouter();
  const { hasPermission, actionCount, approvals } = useDashboard();
  const pendingApprovals = approvals.filter((a) => a.status === "Pending").length;

  const operationsLinks: MenuLink[] = [
    {
      label: "New Booking",
      subtitle: "Reserve Ground or First Floor",
      href: "/bookings/new",
      icon: CalendarPlus,
      permissionModule: "Bookings",
      requiredAction: "canCreate",
    },
    {
      label: "Global Search",
      subtitle: "Find bookings, customers & receipts",
      href: "/search",
      icon: Search,
      permissionModule: "Search",
    },
    {
      label: "Property Inspections",
      subtitle: "7-point checklist & electricity meter",
      href: "/inspections",
      icon: ClipboardCheck,
      permissionModule: "Inspections",
    },
    {
      label: "Expenses",
      subtitle: "Record & track centre expenses",
      href: "/expenses",
      icon: Wallet,
      permissionModule: "Expenses",
    },
    {
      label: "Deposit Refunds",
      subtitle: "Deductions & refund settlement",
      href: "/deposits/1056",
      icon: RotateCcw,
      permissionModule: "Deposit Refunds",
    },
    {
      label: "Invoices & Receipts",
      subtitle: "Print & download PDF invoices",
      href: "/invoices/1056",
      icon: Receipt,
      permissionModule: "Invoices & Receipts",
    },
    {
      label: "Customers",
      subtitle: "Applicant directory & ledgers",
      href: "/customers",
      icon: Users,
      permissionModule: "Customers",
    },
    {
      label: "Staff Attendance (GPS)",
      subtitle: "Check-in & geo-fence logs",
      href: "/attendance",
      icon: UserCheck,
      permissionModule: "Attendance",
    },
    {
      label: "Notifications",
      subtitle: "Alerts & pending reminders",
      href: "/notifications",
      icon: Bell,
      badge: actionCount,
      permissionModule: "Notifications",
    },
  ];

  const adminLinks: MenuLink[] = [
    {
      label: "Approvals",
      subtitle: "Approve requests & send instructions",
      href: "/approvals",
      icon: CheckSquare,
      badge: pendingApprovals,
      permissionModule: "Approvals",
    },
    {
      label: "Analytics",
      subtitle: "Revenue, occupancy & KPI charts",
      href: "/analytics",
      icon: BarChart3,
      permissionModule: "Analytics",
    },
    {
      label: "Reports & Export",
      subtitle: "5-tab financial reports & CSV",
      href: "/reports",
      icon: FileSpreadsheet,
      permissionModule: "Reports",
    },
    {
      label: "Users & Roles",
      subtitle: "Manage staff accounts & permissions",
      href: "/users",
      icon: Users,
      permissionModule: "Users",
    },
    {
      label: "Activity Log",
      subtitle: "Full audit trail & CSV export",
      href: "/audit-logs",
      icon: History,
      permissionModule: "Audit Logs",
    },
    {
      label: "Settings",
      subtitle: "Pricing, electricity rate & geo-fence",
      href: "/settings",
      icon: Settings,
      permissionModule: "Settings",
    },
  ];

  const visibleOperations = operationsLinks.filter((item) =>
    hasPermission(item.permissionModule, item.requiredAction || "canView")
  );
  const visibleAdmin = adminLinks.filter((item) =>
    hasPermission(item.permissionModule, item.requiredAction || "canView")
  );

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore
    } finally {
      router.push("/login");
    }
  };

  const renderSection = (title: string, items: MenuLink[]) => (
    <section className="space-y-2.5">
      <h2 className="text-[12px] font-extrabold uppercase tracking-wider text-[#5B6474] px-1">
        {title}
      </h2>
      <div className="bg-white rounded-2xl border border-[#EFE4CC] divide-y divide-[#F1ECE1] overflow-hidden shadow-2xs">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#FAF7F2] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#FAF5EB] border border-[#EFE4CC] text-[#0B2A5B] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-[#C9971C]" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-[#0B2A5B] text-[14px] truncate">
                    {item.label}
                  </div>
                  <div className="text-[11.5px] text-[#5B6474] truncate">{item.subtitle}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#E2B544] text-[#041535] text-[11px] font-bold inline-flex items-center justify-center">
                    {item.badge}
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );

  return (
    <PageShell title="More Menu" subtitle="All modules, reports, and settings">
      {visibleOperations.length > 0 && renderSection("Operations", visibleOperations)}

      {visibleAdmin.length > 0 && renderSection("Administration & Reports", visibleAdmin)}

      <div className="space-y-2.5 pt-1">
        <Link
          href="/help"
          className="bg-white rounded-2xl border border-[#EFE4CC] px-4 py-3.5 flex items-center justify-between hover:bg-[#FAF7F2]"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FAF5EB] border border-[#EFE4CC] flex items-center justify-center">
              <HelpCircle className="w-4 h-4 text-[#0B2A5B]" />
            </div>
            <span className="font-bold text-[#0B2A5B] text-[14px]">Help &amp; User Guide</span>
          </div>
          <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
        </Link>

        <button
          type="button"
          onClick={handleLogout}
          style={{
            minHeight: "48px",
            background: "linear-gradient(135deg, #071E47 0%, #0B2A5B 100%)",
          }}
          className="w-full rounded-2xl text-white text-[14.5px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Logout</span>
        </button>
      </div>
    </PageShell>
  );
}
