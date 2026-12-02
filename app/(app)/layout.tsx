import React from "react";
import { redirect } from "next/navigation";
import Sidebar from "@/components/layout/Sidebar";
import Topbar from "@/components/layout/Topbar";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import GeofenceSessionGuard from "@/components/common/GeofenceSessionGuard";
import RoutePermissionGuard from "@/components/common/RoutePermissionGuard";
import { DashboardProvider } from "@/lib/context/DashboardContext";
import { getSessionPayload } from "@/lib/api/backend";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSessionPayload();

  if (!session) {
    redirect("/login");
  }

  const rawRole = String(session.role || "manager").toLowerCase();
  const systemRole: "admin" | "manager" | "accountant" | "staff" =
    rawRole === "admin" || rawRole === "accountant" || rawRole === "staff"
      ? rawRole
      : "manager";
  const role: "manager" | "admin" = systemRole === "admin" ? "admin" : "manager";
  const userId = session.userId || systemRole;

  return (
    <DashboardProvider initialRole={role} initialSystemRole={systemRole} initialUserId={userId}>
      <div
        style={{ backgroundColor: "#FAF5EB" }}
        className="min-h-screen flex font-sans text-ink antialiased"
      >
        {/* Responsive Sidebar */}
        <Sidebar />

        {/* Content Area with Topbar */}
        <div className="flex-1 flex flex-col min-w-0">
          <Topbar />
          <GeofenceSessionGuard />
          <main style={{ backgroundColor: "#FAF5EB" }} className="flex-1 pb-20 lg:pb-0 print:pb-0 print:bg-white">
            <RoutePermissionGuard>{children}</RoutePermissionGuard>
          </main>
        </div>

        <MobileBottomNav />
      </div>
    </DashboardProvider>
  );
}
