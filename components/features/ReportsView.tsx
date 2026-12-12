"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Filter, Printer, ShieldAlert } from "lucide-react";
import { useDashboard } from "@/lib/context/DashboardContext";
import PageShell from "@/components/common/PageShell";
import StatusBadge from "@/components/common/StatusBadge";
import { enumerateDatesDesc, formatAttendanceDayTitle } from "@/components/features/AttendanceHistorySection";
import {
  buildConsolidatedDayEntries,
  buildTrackedStaffRoster,
} from "@/lib/utils/attendance";
import { formatBookingCode, formatShortDate, getTodayISO } from "@/lib/utils/bookings";

type ReportTab = "bookings" | "payments" | "expenses" | "refunds" | "maintenance" | "attendance";

const REPORT_TABS: Array<{ id: ReportTab; label: string }> = [
  { id: "bookings", label: "Bookings" },
  { id: "payments", label: "Collections & Payments" },
  { id: "expenses", label: "Expenses" },
  { id: "refunds", label: "Deposit Refunds" },
  { id: "maintenance", label: "Maintenance & Repairs" },
  { id: "attendance", label: "Staff Attendance" },
];

export default function ReportsView() {
  const { role, bookings, payments, expenses, refunds, tickets, users, staffAttendance, staffAttendanceLogs } = useDashboard();

  const [activeTab, setActiveTab] = useState<ReportTab>("bookings");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [hallFilter, setHallFilter] = useState<"All" | "Ground Floor" | "Ground + First Floor">(
    "All"
  );

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (hallFilter !== "All" && b.hall !== hallFilter) return false;
      if (fromDate && b.dateISO < fromDate) return false;
      if (toDate && b.dateISO > toDate) return false;
      return true;
    });
  }, [bookings, hallFilter, fromDate, toDate]);

  const matchingReceiptSet = useMemo(
    () => new Set(filteredBookings.map((b) => b.receiptNo)),
    [filteredBookings]
  );

  const hasBookingFilter = Boolean(fromDate || toDate || hallFilter !== "All");

  const filteredPayments = useMemo(() => {
    if (!hasBookingFilter) return payments;
    return payments.filter((p) => matchingReceiptSet.has(p.bookingReceiptNo));
  }, [payments, hasBookingFilter, matchingReceiptSet]);

  const filteredRefunds = useMemo(() => {
    if (!hasBookingFilter) return refunds;
    return refunds.filter((r) => matchingReceiptSet.has(r.bookingReceiptNo));
  }, [refunds, hasBookingFilter, matchingReceiptSet]);

  const filteredTickets = useMemo(() => {
    if (hallFilter === "All") return tickets;
    return tickets.filter((t) =>
      hallFilter === "Ground Floor"
        ? t.location.toLowerCase().includes("ground")
        : t.location.toLowerCase().includes("first") || t.location.toLowerCase().includes("hall")
    );
  }, [tickets, hallFilter]);

  const todayISO = getTodayISO();
  const filteredAttendance = useMemo(() => {
    const roster = buildTrackedStaffRoster(users, staffAttendance, staffAttendanceLogs);
    const logsByDate = new Map<string, typeof staffAttendanceLogs>();
    for (const log of staffAttendanceLogs) {
      const arr = logsByDate.get(log.dateISO) || [];
      arr.push(log);
      logsByDate.set(log.dateISO, arr);
    }

    let targetDates: string[];
    if (fromDate && toDate) {
      const cappedEnd = toDate > todayISO ? todayISO : toDate;
      targetDates = enumerateDatesDesc(fromDate, cappedEnd, 62);
    } else if (fromDate) {
      targetDates = enumerateDatesDesc(fromDate, todayISO, 62);
    } else if (toDate) {
      const cappedEnd = toDate > todayISO ? todayISO : toDate;
      const monthStart = `${cappedEnd.slice(0, 7)}-01`;
      targetDates = enumerateDatesDesc(monthStart, cappedEnd, 62);
    } else {
      const uniqueDates = new Set<string>([todayISO]);
      for (const l of staffAttendanceLogs) uniqueDates.add(l.dateISO);
      targetDates = Array.from(uniqueDates).sort((a, b) => b.localeCompare(a));
    }

    return targetDates.flatMap((dISO) =>
      buildConsolidatedDayEntries(logsByDate.get(dISO) || [], dISO, todayISO, roster)
    );
  }, [users, staffAttendance, staffAttendanceLogs, fromDate, toDate, todayISO]);

  // 6 Summary Metrics
  const grossRent = useMemo(
    () => filteredBookings.reduce((s, b) => s + (b.isFreeUse ? 0 : b.rent), 0),
    [filteredBookings]
  );
  const acBookingCount = useMemo(
    () => filteredBookings.filter((b) => b.isAC).length,
    [filteredBookings]
  );
  const totalCollections = useMemo(
    () => filteredPayments.reduce((s, p) => s + p.amount, 0),
    [filteredPayments]
  );
  const totalExpenses = useMemo(
    () => expenses.reduce((s, e) => s + e.amount, 0),
    [expenses]
  );
  const netSurplus = totalCollections - totalExpenses;

  const handleExportCSV = () => {
    let headers: string[] = [];
    let rows: string[][] = [];

    if (activeTab === "bookings") {
      headers = ["Booking Code", "Event", "Applicant", "Hall", "AC", "Date", "Rent", "Deposit", "Paid", "Status"];
      rows = filteredBookings.map((b) => [
        formatBookingCode(b.receiptNo),
        b.eventTitle,
        b.applicantName,
        b.hall,
        b.isAC ? "Yes" : "No",
        b.dateLabel,
        String(b.rent),
        String(b.deposit),
        String(b.paid),
        b.status,
      ]);
    } else if (activeTab === "payments") {
      headers = ["Receipt No", "Booking", "Applicant", "Type", "Mode", "Reference", "Date", "Amount"];
      rows = filteredPayments.map((p) => [
        p.receiptNo,
        formatBookingCode(p.bookingReceiptNo),
        p.applicantName,
        p.type,
        p.mode,
        p.reference,
        p.dateLabel,
        String(p.amount),
      ]);
    } else if (activeTab === "expenses") {
      headers = ["Title", "Category", "Paid To", "Date", "Amount", "Status"];
      rows = expenses.map((e) => [
        e.title,
        e.category,
        e.paidTo,
        e.dateLabel,
        String(e.amount),
        e.status,
      ]);
    } else if (activeTab === "refunds") {
      headers = ["Booking", "Applicant", "Event Date", "Held", "Deduction", "Net Refund", "Mode", "Status"];
      rows = filteredRefunds.map((r) => [
        formatBookingCode(r.bookingReceiptNo),
        r.applicantName,
        r.eventDate,
        String(r.heldAmount),
        String(r.deductionAmount),
        String(Math.max(0, r.heldAmount - r.deductionAmount)),
        r.refundMode,
        r.status,
      ]);
    } else if (activeTab === "attendance") {
      headers = ["Date", "Staff Name", "Role", "Punch In", "Punch Out", "Total Hours", "Punches", "Geo Verified", "Status"];
      rows = filteredAttendance.map((a) => [
        formatShortDate(a.dateISO),
        a.name,
        a.roleTitle,
        a.checkInTime,
        a.checkOutTime,
        a.workedHoursLabel,
        String(a.punchCount),
        a.status === "Absent"
          ? "Absent"
          : a.status === "On Leave"
            ? "On Leave"
            : a.geoVerified
              ? "Verified"
              : "Off-site",
        a.status,
      ]);
    } else {
      headers = ["Ticket No", "Title", "Category", "Location", "Priority", "Est. Cost", "Raised By", "Status"];
      rows = filteredTickets.map((t) => [
        t.ticketNo,
        t.title,
        t.category,
        t.location,
        t.priority,
        String(t.estimatedCost),
        t.raisedBy,
        t.status,
      ]);
    }

    const escapeCsv = (val: string) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const csvContent = [headers, ...rows].map((r) => r.map(escapeCsv).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `valibhoy-${activeTab}-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (role !== "admin") {
    return (
      <PageShell title="Reports & Export" subtitle="View booking and money summaries or print / download CSV.">
        <div className="bg-white rounded-2xl border border-[#EFE4CC] p-8 max-w-lg text-center space-y-3 mx-auto">
          <ShieldAlert className="w-10 h-10 text-[#C9971C] mx-auto" />
          <h2 className="text-[18px] font-bold text-[#0B2A5B]">Admin Access Only</h2>
          <p className="text-[13.5px] text-[#5B6474]">
            Financial and operational reports are restricted to Admin users.
          </p>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B2A5B] text-white text-[13px] font-bold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Dashboard</span>
          </Link>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell
      title="Reports & Export"
      subtitle="Filter by date range or hall, inspect totals, and export CSV or print."
      rightSlot={
        <div className="no-print flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            style={{ minHeight: "40px" }}
            className="interactive-btn px-3.5 py-2 rounded-xl bg-white border border-[#EFE4CC] text-[#0B2A5B] text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer hover:border-[#E2B544]"
          >
            <Download className="w-4 h-4 text-[#C9971C]" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            style={{ minHeight: "40px" }}
            className="interactive-btn px-3.5 py-2 rounded-xl bg-[#0B2A5B] text-white text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-[#E2B544]" />
            <span>Print</span>
          </button>
        </div>
      }
    >
      {/* Filters Bar */}
      <div className="no-print bg-white rounded-2xl border border-[#EFE4CC] p-4 flex flex-wrap items-end gap-3 shadow-2xs">
        <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#0B2A5B] mr-1 self-center">
          <Filter className="w-4 h-4 text-[#C9971C]" />
          <span>Filters:</span>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#5B6474] mb-1">From Date</label>
          <input
            type="date"
            aria-label="From Date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="h-10 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] px-3 text-[12.5px] font-semibold text-[#0B2A5B]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#5B6474] mb-1">To Date</label>
          <input
            type="date"
            aria-label="To Date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="h-10 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] px-3 text-[12.5px] font-semibold text-[#0B2A5B]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#5B6474] mb-1">Hall</label>
          <select
            aria-label="Filter by Hall"
            value={hallFilter}
            onChange={(e) => setHallFilter(e.target.value as typeof hallFilter)}
            className="h-10 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] px-3 text-[12.5px] font-semibold text-[#0B2A5B]"
          >
            <option value="All">All Halls</option>
            <option value="Ground Floor">Ground Floor</option>
            <option value="Ground + First Floor">Ground + First Floor</option>
          </select>
        </div>
        {hasBookingFilter && (
          <button
            type="button"
            onClick={() => {
              setFromDate("");
              setToDate("");
              setHallFilter("All");
            }}
            className="h-9 px-3 rounded-xl border border-[#EFE4CC] text-[12px] font-bold text-[#C62828] hover:bg-red-50 cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>

      {/* 6 Summary Metric Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-3">
        <div className="bg-white rounded-xl sm:rounded-2xl border border-[#EFE4CC] p-3 sm:p-4">
          <div className="text-[11px] sm:text-[11.5px] font-semibold text-[#5B6474]">Bookings</div>
          <div className="text-[18px] sm:text-[20px] font-extrabold text-[#0B2A5B] mt-0.5">
            {filteredBookings.length}
          </div>
        </div>
        <div className="bg-white rounded-xl sm:rounded-2xl border border-[#EFE4CC] p-3 sm:p-4">
          <div className="text-[11px] sm:text-[11.5px] font-semibold text-[#5B6474]">Gross Rent</div>
          <div className="notranslate text-[16px] sm:text-[18px] xl:text-[19px] font-extrabold text-[#0B2A5B] mt-0.5 whitespace-nowrap">
            ₹{grossRent.toLocaleString("en-IN")}
          </div>
        </div>
        <div className="bg-white rounded-xl sm:rounded-2xl border border-[#EFE4CC] p-3 sm:p-4">
          <div className="text-[11px] sm:text-[11.5px] font-semibold text-[#5B6474]">A.C.</div>
          <div className="text-[18px] sm:text-[20px] font-extrabold text-[#0B2A5B] mt-0.5">
            {acBookingCount}
          </div>
        </div>
        <div className="bg-white rounded-xl sm:rounded-2xl border border-[#EFE4CC] p-3 sm:p-4">
          <div className="text-[11px] sm:text-[11.5px] font-semibold text-[#5B6474]">Collected</div>
          <div className="notranslate text-[16px] sm:text-[18px] xl:text-[19px] font-extrabold text-[#15803D] mt-0.5 whitespace-nowrap">
            ₹{totalCollections.toLocaleString("en-IN")}
          </div>
        </div>
        <div className="bg-white rounded-xl sm:rounded-2xl border border-[#EFE4CC] p-3 sm:p-4">
          <div className="text-[11px] sm:text-[11.5px] font-semibold text-[#5B6474]">Expenses</div>
          <div className="notranslate text-[16px] sm:text-[18px] xl:text-[19px] font-extrabold text-[#C62828] mt-0.5 whitespace-nowrap">
            ₹{totalExpenses.toLocaleString("en-IN")}
          </div>
        </div>
        <div className="bg-white rounded-xl sm:rounded-2xl border border-[#EFE4CC] p-3 sm:p-4">
          <div className="text-[11px] sm:text-[11.5px] font-semibold text-[#5B6474]">Net Surplus</div>
          <div
            className={`notranslate text-[16px] sm:text-[18px] xl:text-[19px] font-extrabold mt-0.5 whitespace-nowrap ${
              netSurplus >= 0 ? "text-[#15803D]" : "text-[#C62828]"
            }`}
          >
            ₹{netSurplus.toLocaleString("en-IN")}
          </div>
        </div>
      </div>

      {/* 5 Report Tabs */}
      <div className="no-print flex flex-wrap gap-2">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2 rounded-xl text-[13px] font-bold cursor-pointer border transition-colors ${
              activeTab === t.id
                ? "bg-[#0B2A5B] text-white border-[#0B2A5B]"
                : "bg-white text-[#0B2A5B] border-[#EFE4CC] hover:border-[#E2B544]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Active Report Table */}
      <div className="bg-white rounded-2xl border border-[#EFE4CC] overflow-hidden shadow-2xs">
        <div className="overflow-x-auto stack-lg" tabIndex={0} aria-label="Report data table">
          {activeTab === "bookings" && (
            <table data-stack className="w-full text-left text-[13px] min-w-[760px]">
              <thead className="bg-[#FAF7F2] text-[#5B6474] border-b border-[#EFE4CC]">
                <tr>
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Event &amp; Applicant</th>
                  <th className="py-3 px-4">Hall</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Rent</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1ECE1]">
                {filteredBookings.map((b) => (
                  <tr key={b.id} className="hover:bg-[#FAF7F2]/60">
                    <td data-label="Code" className="py-3 px-4 notranslate font-bold text-[#0B2A5B]">
                      {formatBookingCode(b.receiptNo)}
                    </td>
                    <td data-label="Event & Applicant" className="py-3 px-4">
                      <div className="font-bold text-[#0B2A5B]">{b.eventTitle}</div>
                      <div className="text-[11.5px] text-[#5B6474]">{b.applicantName}</div>
                    </td>
                    <td data-label="Hall" className="py-3 px-4 text-[#14213D]">
                      {b.hall} {b.isAC ? "(AC)" : ""}
                    </td>
                    <td data-label="Date" className="py-3 px-4 text-[#5B6474]">{b.dateLabel}</td>
                    <td data-label="Rent" className="py-3 px-4 text-right notranslate font-semibold">
                      ₹{b.rent.toLocaleString("en-IN")}
                    </td>
                    <td data-label="Paid" className="py-3 px-4 text-right notranslate font-bold text-[#15803D]">
                      ₹{b.paid.toLocaleString("en-IN")}
                    </td>
                    <td data-label="Status" className="py-3 px-4 text-right">
                      <StatusBadge status={b.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#FAF7F2] border-t border-[#EFE4CC] font-extrabold text-[#0B2A5B]">
                <tr>
                  <td colSpan={4} className="py-3 px-4">
                    Totals ({filteredBookings.length} bookings)
                  </td>
                  <td data-label="Rent" className="py-3 px-4 text-right notranslate">
                    ₹{grossRent.toLocaleString("en-IN")}
                  </td>
                  <td data-label="Paid" className="py-3 px-4 text-right notranslate text-[#15803D]">
                    ₹{filteredBookings.reduce((s, b) => s + b.paid, 0).toLocaleString("en-IN")}
                  </td>
                  <td data-label="Status" />
                </tr>
              </tfoot>
            </table>
          )}

          {activeTab === "payments" && (
            <table data-stack className="w-full text-left text-[13px] min-w-[720px]">
              <thead className="bg-[#FAF7F2] text-[#5B6474] border-b border-[#EFE4CC]">
                <tr>
                  <th className="py-3 px-4">Receipt</th>
                  <th className="py-3 px-4">Booking / Applicant</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Mode &amp; Ref</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1ECE1]">
                {filteredPayments.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAF7F2]/60">
                    <td data-label="Receipt" className="py-3 px-4 notranslate font-bold text-[#0B2A5B]">{p.receiptNo}</td>
                    <td data-label="Booking / Applicant" className="py-3 px-4">
                      <div className="font-bold text-[#0B2A5B]">
                        {formatBookingCode(p.bookingReceiptNo)}
                      </div>
                      <div className="text-[11.5px] text-[#5B6474]">{p.applicantName}</div>
                    </td>
                    <td data-label="Type" className="py-3 px-4">{p.type}</td>
                    <td data-label="Mode & Ref" className="py-3 px-4 text-[#5B6474]">
                      {p.mode} {p.reference ? `· ${p.reference}` : ""}
                    </td>
                    <td data-label="Date" className="py-3 px-4 text-[#5B6474]">{p.dateLabel}</td>
                    <td data-label="Amount" className="py-3 px-4 text-right notranslate font-bold text-[#15803D]">
                      ₹{p.amount.toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#FAF7F2] border-t border-[#EFE4CC] font-extrabold text-[#0B2A5B]">
                <tr>
                  <td colSpan={5} className="py-3 px-4">
                    Total Collections ({filteredPayments.length} receipts)
                  </td>
                  <td data-label="Amount" className="py-3 px-4 text-right notranslate text-[#15803D]">
                    ₹{totalCollections.toLocaleString("en-IN")}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}

          {activeTab === "expenses" && (
            <table data-stack className="w-full text-left text-[13px] min-w-[680px]">
              <thead className="bg-[#FAF7F2] text-[#5B6474] border-b border-[#EFE4CC]">
                <tr>
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Paid To</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1ECE1]">
                {expenses.map((e) => (
                  <tr key={e.id} className="hover:bg-[#FAF7F2]/60">
                    <td data-label="Title" className="py-3 px-4 font-bold text-[#0B2A5B]">{e.title}</td>
                    <td data-label="Category" className="py-3 px-4">{e.category}</td>
                    <td data-label="Paid To" className="py-3 px-4 text-[#5B6474]">{e.paidTo}</td>
                    <td data-label="Date" className="py-3 px-4 text-[#5B6474]">{e.dateLabel}</td>
                    <td data-label="Amount" className="py-3 px-4 text-right notranslate font-bold text-[#C62828]">
                      ₹{e.amount.toLocaleString("en-IN")}
                    </td>
                    <td data-label="Status" className="py-3 px-4 text-right">
                      <StatusBadge status={e.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#FAF7F2] border-t border-[#EFE4CC] font-extrabold text-[#0B2A5B]">
                <tr>
                  <td colSpan={4} className="py-3 px-4">
                    Total Expenses ({expenses.length} entries)
                  </td>
                  <td data-label="Amount" className="py-3 px-4 text-right notranslate text-[#C62828]">
                    ₹{totalExpenses.toLocaleString("en-IN")}
                  </td>
                  <td data-label="Status" />
                </tr>
              </tfoot>
            </table>
          )}

          {activeTab === "refunds" && (
            <table data-stack className="w-full text-left text-[13px] min-w-[760px]">
              <thead className="bg-[#FAF7F2] text-[#5B6474] border-b border-[#EFE4CC]">
                <tr>
                  <th className="py-3 px-4">Booking</th>
                  <th className="py-3 px-4">Applicant</th>
                  <th className="py-3 px-4 text-right">Held</th>
                  <th className="py-3 px-4 text-right">Deductions</th>
                  <th className="py-3 px-4 text-right">Net Refund</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1ECE1]">
                {filteredRefunds.map((r) => (
                  <tr key={r.id} className="hover:bg-[#FAF7F2]/60">
                    <td data-label="Booking" className="py-3 px-4 notranslate font-bold text-[#0B2A5B]">
                      {formatBookingCode(r.bookingReceiptNo)}
                    </td>
                    <td data-label="Applicant" className="py-3 px-4">
                      <div className="font-bold text-[#0B2A5B]">{r.applicantName}</div>
                      <div className="text-[11.5px] text-[#5B6474]">{r.eventDate}</div>
                    </td>
                    <td data-label="Held" className="py-3 px-4 text-right notranslate">
                      ₹{r.heldAmount.toLocaleString("en-IN")}
                    </td>
                    <td data-label="Deductions" className="py-3 px-4 text-right notranslate text-[#C62828] font-semibold">
                      ₹{r.deductionAmount.toLocaleString("en-IN")}
                    </td>
                    <td data-label="Net Refund" className="py-3 px-4 text-right notranslate text-[#15803D] font-bold">
                      ₹{Math.max(0, r.heldAmount - r.deductionAmount).toLocaleString("en-IN")}
                    </td>
                    <td data-label="Mode" className="py-3 px-4">{r.refundMode}</td>
                    <td data-label="Status" className="py-3 px-4 text-right">
                      <StatusBadge status={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#FAF7F2] border-t border-[#EFE4CC] font-extrabold text-[#0B2A5B]">
                <tr>
                  <td colSpan={2} className="py-3 px-4">
                    Totals ({filteredRefunds.length} refunds)
                  </td>
                  <td data-label="Held" className="py-3 px-4 text-right notranslate">
                    ₹{filteredRefunds.reduce((s, r) => s + r.heldAmount, 0).toLocaleString("en-IN")}
                  </td>
                  <td data-label="Deductions" className="py-3 px-4 text-right notranslate text-[#C62828]">
                    ₹{filteredRefunds.reduce((s, r) => s + r.deductionAmount, 0).toLocaleString("en-IN")}
                  </td>
                  <td data-label="Net Refund" className="py-3 px-4 text-right notranslate text-[#15803D]">
                    ₹
                    {filteredRefunds
                      .reduce((s, r) => s + Math.max(0, r.heldAmount - r.deductionAmount), 0)
                      .toLocaleString("en-IN")}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          )}

          {activeTab === "maintenance" && (
            <table data-stack className="w-full text-left text-[13px] min-w-[740px]">
              <thead className="bg-[#FAF7F2] text-[#5B6474] border-b border-[#EFE4CC]">
                <tr>
                  <th className="py-3 px-4">Ticket</th>
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4">Category &amp; Location</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4 text-right">Est. Cost</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1ECE1]">
                {filteredTickets.map((t) => (
                  <tr key={t.id} className="hover:bg-[#FAF7F2]/60">
                    <td data-label="Ticket" className="py-3 px-4 notranslate font-bold text-[#0B2A5B]">{t.ticketNo}</td>
                    <td data-label="Title" className="py-3 px-4 font-bold text-[#0B2A5B]">{t.title}</td>
                    <td data-label="Category & Location" className="py-3 px-4 text-[#5B6474]">
                      {t.category} · {t.location}
                    </td>
                    <td data-label="Priority" className="py-3 px-4">
                      <StatusBadge status={t.priority} />
                    </td>
                    <td data-label="Est. Cost" className="py-3 px-4 text-right notranslate font-bold">
                      ₹{t.estimatedCost.toLocaleString("en-IN")}
                    </td>
                    <td data-label="Status" className="py-3 px-4 text-right">
                      <StatusBadge status={t.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#FAF7F2] border-t border-[#EFE4CC] font-extrabold text-[#0B2A5B]">
                <tr>
                  <td colSpan={4} className="py-3 px-4">
                    Total Repair Estimate ({filteredTickets.length} tickets)
                  </td>
                  <td data-label="Est. Cost" className="py-3 px-4 text-right notranslate">
                    ₹{filteredTickets.reduce((s, t) => s + t.estimatedCost, 0).toLocaleString("en-IN")}
                  </td>
                  <td data-label="Status" />
                </tr>
              </tfoot>
            </table>
          )}

          {activeTab === "attendance" && (
            <table data-stack className="w-full text-left text-[13px] min-w-[780px]">
              <thead className="bg-[#FAF7F2] text-[#5B6474] border-b border-[#EFE4CC]">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Staff</th>
                  <th className="py-3 px-4">Punch In</th>
                  <th className="py-3 px-4">Punch Out</th>
                  <th className="py-3 px-4">Total Hours</th>
                  <th className="py-3 px-4">Punches</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1ECE1]">
                {filteredAttendance.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#5B6474]">
                      No attendance records match the selected date range.
                    </td>
                  </tr>
                ) : (
                  filteredAttendance.map((a) => (
                    <tr key={a.id} className="hover:bg-[#FAF7F2]/60">
                      <td data-label="Date" className="py-3 px-4 notranslate font-bold text-[#0B2A5B]">
                        {formatAttendanceDayTitle(a.dateISO, todayISO)}
                      </td>
                      <td data-label="Staff" className="py-3 px-4">
                        <div className="font-bold text-[#0B2A5B]">{a.name}</div>
                        <div className="text-[11.5px] text-[#5B6474]">{a.roleTitle}</div>
                      </td>
                      <td data-label="Punch In" className="py-3 px-4 notranslate font-semibold text-[#14213D]">
                        {a.checkInTime}
                      </td>
                      <td data-label="Punch Out" className="py-3 px-4 notranslate text-[#5B6474]">
                        {a.checkOutTime}
                      </td>
                      <td data-label="Total Hours" className="py-3 px-4 notranslate font-bold text-[#0B2A5B]">
                        {a.workedHoursLabel}
                      </td>
                      <td data-label="Punches" className="py-3 px-4 text-[#5B6474]">
                        {a.punchCount || "—"}
                      </td>
                      <td data-label="Status" className="py-3 px-4 text-right">
                        <StatusBadge status={a.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </PageShell>
  );
}
