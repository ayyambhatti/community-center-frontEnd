"use client";

import React, { useMemo, useState } from "react";
import { Calendar, Clock, Download } from "lucide-react";
import StatusBadge from "@/components/common/StatusBadge";
import { type StaffAttendanceLogEntry } from "@/lib/mock/dashboard";
import {
  buildConsolidatedDayEntries,
  calculateDayWorkedMinutes,
  type DailyAttendanceEntry,
  formatWorkedDuration,
  getCheckOutReasonMeta,
  matchesRosterPerson,
  type RosterPerson,
} from "@/lib/utils/attendance";

export function CheckOutReasonBadge({
  punch,
}: {
  punch: Pick<StaffAttendanceLogEntry, "checkOutTime" | "checkOutReason">;
}) {
  const meta = getCheckOutReasonMeta(punch);
  if (!meta) return null;
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold leading-none ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}
import { formatShortDate } from "@/lib/utils/bookings";

type RangePreset = "today" | "7d" | "month" | "30d" | "all" | "custom";

function toLocalDateISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function shiftDateISO(dateISO: string, deltaDays: number): string {
  const d = new Date(`${dateISO}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateISO;
  d.setDate(d.getDate() + deltaDays);
  return toLocalDateISO(d);
}

export function formatAttendanceDayTitle(dateISO: string, todayISO: string): string {
  const formatted = formatShortDate(dateISO);
  if (dateISO === todayISO) return `Today · ${formatted}`;
  if (dateISO === shiftDateISO(todayISO, -1)) return `Yesterday · ${formatted}`;
  return formatted;
}

export function enumerateDatesDesc(startISO: string, endISO: string, maxDays = 93): string[] {
  if (!startISO || !endISO || startISO > endISO) return [];
  const start = new Date(`${startISO}T00:00:00`);
  const end = new Date(`${endISO}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [];

  const result: string[] = [];
  const cur = new Date(end.getTime());
  while (cur >= start && result.length < maxDays) {
    result.push(toLocalDateISO(cur));
    cur.setDate(cur.getDate() - 1);
  }
  return result;
}

function exportPersonHistoryCsv(person: RosterPerson, rows: DailyAttendanceEntry[]) {
  const csvRows = [
    ["Date", "Staff Name", "Role", "Punch In", "Punch Out", "Punch Out Reason", "Total Hours", "Punches", "Status"],
    ...rows.map((r) => [
      formatShortDate(r.dateISO),
      person.name,
      person.roleTitle,
      r.checkInTime,
      r.checkOutTime,
      getCheckOutReasonMeta(r)?.label || "",
      r.workedHoursLabel,
      String(r.punchCount),
      r.status,
    ]),
  ];
  const csv = csvRows
    .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `attendance-${person.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function AttendanceHistorySection({
  person,
  allLogs,
  logsByDate,
  todayISO,
  initialPreset = "month",
  initialFromDate,
  initialToDate,
  title,
  subtitle,
}: {
  person: RosterPerson;
  allLogs: StaffAttendanceLogEntry[];
  logsByDate: Map<string, StaffAttendanceLogEntry[]>;
  todayISO: string;
  initialPreset?: RangePreset;
  initialFromDate?: string;
  initialToDate?: string;
  title?: string;
  subtitle?: string;
}) {
  const monthStart = `${todayISO.slice(0, 7)}-01`;
  const [preset, setPreset] = useState<RangePreset>(initialPreset);
  const [fromDate, setFromDate] = useState(initialFromDate || monthStart);
  const [toDate, setToDate] = useState(initialToDate || todayISO);
  const [expandedRowIds, setExpandedRowIds] = useState<Record<string, boolean>>({});

  const applyPreset = (next: RangePreset) => {
    setPreset(next);
    if (next === "today") {
      setFromDate(todayISO);
      setToDate(todayISO);
    } else if (next === "7d") {
      setFromDate(shiftDateISO(todayISO, -6));
      setToDate(todayISO);
    } else if (next === "month") {
      setFromDate(monthStart);
      setToDate(todayISO);
    } else if (next === "30d") {
      setFromDate(shiftDateISO(todayISO, -29));
      setToDate(todayISO);
    }
  };

  const targetDates = useMemo(() => {
    if (preset === "all") {
      const uniqueSet = new Set<string>([todayISO]);
      for (const l of allLogs) {
        if (matchesRosterPerson(l, person)) uniqueSet.add(l.dateISO);
      }
      return Array.from(uniqueSet).sort((a, b) => b.localeCompare(a));
    }
    const rawEnd = toDate || todayISO;
    const cappedEnd = rawEnd > todayISO ? todayISO : rawEnd;
    const start = fromDate || cappedEnd;
    const dateSet = new Set(start <= cappedEnd ? enumerateDatesDesc(start, cappedEnd, 93) : []);
    for (const l of allLogs) {
      if (
        matchesRosterPerson(l, person) &&
        l.dateISO >= start &&
        l.dateISO <= (preset === "month" ? `${todayISO.slice(0, 7)}-31` : rawEnd)
      ) {
        dateSet.add(l.dateISO);
      }
    }
    return Array.from(dateSet).sort((a, b) => b.localeCompare(a));
  }, [preset, fromDate, toDate, todayISO, allLogs, person]);

  const dailyRows = useMemo<DailyAttendanceEntry[]>(() => {
    const singleRoster = [person];
    const out: DailyAttendanceEntry[] = [];
    for (const dISO of targetDates) {
      const dayLogsForPerson = (logsByDate.get(dISO) || []).filter((l) =>
        matchesRosterPerson(l, person)
      );
      out.push(...buildConsolidatedDayEntries(dayLogsForPerson, dISO, todayISO, singleRoster));
    }
    return out;
  }, [targetDates, logsByDate, todayISO, person]);

  const summary = useMemo(() => {
    let present = 0;
    let late = 0;
    let onLeave = 0;
    let absent = 0;
    let totalMinutes = 0;
    let hasDuration = false;
    let hasOngoing = false;

    for (const r of dailyRows) {
      if (r.status === "Present") present += 1;
      else if (r.status === "Late") late += 1;
      else if (r.status === "On Leave") onLeave += 1;
      else absent += 1;

      if (r.workedMinutes !== null) {
        totalMinutes += r.workedMinutes;
        hasDuration = true;
      }
      if (r.isOngoing) hasOngoing = true;
    }

    return {
      present,
      late,
      onLeave,
      absent,
      totalHoursLabel: hasDuration ? formatWorkedDuration(totalMinutes, hasOngoing) : "0m",
    };
  }, [dailyRows]);

  const toggleExpand = (id: string) => {
    setExpandedRowIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-4">
      {(title || subtitle) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {title && (
              <h2 style={{ color: "#0B2A5B", fontSize: "16.5px", fontWeight: 700 }}>{title}</h2>
            )}
            {subtitle && <p className="text-[12px] text-[#5B6474] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={() => exportPersonHistoryCsv(person, dailyRows)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAF5EB] border border-[#EFE4CC] text-[12px] font-bold text-[#0B2A5B] hover:border-[#E2B544] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#C9971C]" />
            <span>Export CSV</span>
          </button>
        </div>
      )}

      {/* Date Range Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#FAF7F2] rounded-xl border border-[#EFE4CC] p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[12px] font-bold text-[#0B2A5B] mr-1">
            <Calendar className="w-3.5 h-3.5 text-[#C9971C]" />
            <span>Range:</span>
          </span>
          {(
            [
              { id: "today", label: "Today" },
              { id: "7d", label: "Last 7 Days" },
              { id: "month", label: "This Month" },
              { id: "30d", label: "Last 30 Days" },
              { id: "all", label: "All Recorded" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => applyPreset(opt.id)}
              className={`px-2.5 py-1 rounded-lg text-[11.5px] font-bold cursor-pointer border transition-all ${
                preset === opt.id
                  ? "bg-[#0B2A5B] text-white border-[#0B2A5B]"
                  : "bg-white text-[#14213D] border-[#EFE4CC] hover:border-[#E2B544]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {preset !== "all" && (
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setPreset("custom");
                setFromDate(e.target.value);
              }}
              aria-label="History from date"
              className="h-8 rounded-lg border border-[#E5D9BF] bg-white px-2 text-[12px] font-semibold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
            />
            <span className="text-[12px] text-[#5B6474]">–</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setPreset("custom");
                setToDate(e.target.value);
              }}
              aria-label="History to date"
              className="h-8 rounded-lg border border-[#E5D9BF] bg-white px-2 text-[12px] font-semibold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
            />
          </div>
        )}
      </div>

      {/* Period Summary Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="rounded-xl border border-[#EFE4CC] bg-white p-3">
          <div className="text-[11px] font-semibold text-[#5B6474]">Days Present</div>
          <div className="text-[20px] font-extrabold text-[#15803D] mt-0.5">{summary.present}</div>
        </div>
        <div className="rounded-xl border border-[#EFE4CC] bg-white p-3">
          <div className="text-[11px] font-semibold text-[#5B6474]">Late</div>
          <div className="text-[20px] font-extrabold text-[#8A6510] mt-0.5">{summary.late}</div>
        </div>
        <div className="rounded-xl border border-[#EFE4CC] bg-white p-3">
          <div className="text-[11px] font-semibold text-[#5B6474]">On Leave</div>
          <div className="text-[20px] font-extrabold text-[#0369A1] mt-0.5">{summary.onLeave}</div>
        </div>
        <div className="rounded-xl border border-[#EFE4CC] bg-white p-3">
          <div className="text-[11px] font-semibold text-[#5B6474]">Absent</div>
          <div className="text-[20px] font-extrabold text-[#C62828] mt-0.5">{summary.absent}</div>
        </div>
        <div className="col-span-2 sm:col-span-1 rounded-xl border border-[#EFE4CC] bg-[#FAF5EB]/70 p-3">
          <div className="text-[11px] font-semibold text-[#5B6474] inline-flex items-center gap-1">
            <Clock className="w-3 h-3 text-[#C9971C]" />
            <span>Total Hours</span>
          </div>
          <div className="notranslate text-[20px] font-extrabold text-[#0B2A5B] mt-0.5">
            {summary.totalHoursLabel}
          </div>
        </div>
      </div>

      {/* Mobile Day-by-Day Cards */}
      <div className="md:hidden space-y-2">
        {dailyRows.length === 0 ? (
          <div className="rounded-xl border border-[#EFE4CC] bg-white p-6 text-center text-[13px] text-[#5B6474]">
            No attendance records in this date range.
          </div>
        ) : (
          dailyRows.map((row) => (
            <div
              key={row.id}
              className="rounded-xl border border-[#EFE4CC] bg-white p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="notranslate font-bold text-[#0B2A5B] text-[13.5px]">
                    {formatAttendanceDayTitle(row.dateISO, todayISO)}
                  </div>
                  {row.punchCount > 1 && (
                    <button
                      type="button"
                      onClick={() => toggleExpand(row.id)}
                      className="mt-0.5 px-1.5 py-0.5 rounded bg-[#FAF5EB] border border-[#EFE4CC] text-[10px] font-semibold text-[#0B2A5B] cursor-pointer"
                    >
                      {row.punchCount} punches {expandedRowIds[row.id] ? "▲" : "▼"}
                    </button>
                  )}
                </div>
                <StatusBadge status={row.status} />
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-[#F1ECE1] text-[12px]">
                <div>
                  <div className="text-[#5B6474]">Punch In</div>
                  <div className="notranslate font-bold text-[#0B2A5B]">{row.checkInTime}</div>
                </div>
                <div>
                  <div className="text-[#5B6474]">Punch Out</div>
                  <div className="notranslate font-semibold text-[#5B6474] flex flex-wrap items-center gap-1">
                    <span>{row.checkOutTime}</span>
                    {row.punchCount <= 1 && <CheckOutReasonBadge punch={row} />}
                  </div>
                </div>
                <div>
                  <div className="text-[#5B6474]">Hours</div>
                  <div className="notranslate font-bold text-[#14213D]">{row.workedHoursLabel}</div>
                </div>
              </div>
              {row.punchCount > 1 && expandedRowIds[row.id] && (
                <div className="pt-1.5 border-t border-[#F1ECE1] text-[11px] text-[#5B6474] space-y-0.5">
                  {row.punches.map((p, idx) => {
                    const dur = calculateDayWorkedMinutes([p], row.dateISO, todayISO);
                    return (
                      <div key={p.id} className="notranslate flex flex-wrap items-center gap-1.5">
                        <span>
                          <strong className="text-[#0B2A5B]">Punch #{idx + 1}:</strong> {p.checkInTime} –{" "}
                          {p.checkOutTime} ({formatWorkedDuration(dur.totalMinutes, dur.isOngoing)})
                        </span>
                        <CheckOutReasonBadge punch={p} />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Desktop Day-by-Day Table */}
      <div className="hidden md:block bg-white rounded-xl border border-[#EFE4CC] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[#F1ECE1] bg-[#FAF7F2]/80 text-[11.5px] text-[#5B6474]">
                <th className="py-2.5 px-4 font-semibold">Date</th>
                <th className="py-2.5 px-4 font-semibold">Punch In</th>
                <th className="py-2.5 px-4 font-semibold">Punch Out</th>
                <th className="py-2.5 px-4 font-semibold">Total Hours</th>
                <th className="py-2.5 px-4 font-semibold">Punches</th>
                <th className="py-2.5 px-4 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1ECE1]">
              {dailyRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#5B6474]">
                    No attendance records in this date range.
                  </td>
                </tr>
              ) : (
                dailyRows.map((row) => (
                  <React.Fragment key={row.id}>
                    <tr className="hover:bg-[#FAF7F2]/60">
                      <td className="notranslate py-2.5 px-4 font-bold text-[#0B2A5B]">
                        {formatAttendanceDayTitle(row.dateISO, todayISO)}
                      </td>
                      <td className="notranslate py-2.5 px-4 font-semibold text-[#14213D]">
                        {row.checkInTime}
                      </td>
                      <td className="notranslate py-2.5 px-4 text-[#5B6474]">
                        <div className="inline-flex flex-wrap items-center gap-1.5">
                          <span>{row.checkOutTime}</span>
                          {row.punchCount <= 1 && <CheckOutReasonBadge punch={row} />}
                        </div>
                      </td>
                      <td className="notranslate py-2.5 px-4 font-bold text-[#0B2A5B]">
                        {row.workedHoursLabel}
                      </td>
                      <td className="py-2.5 px-4">
                        {row.punchCount === 0 ? (
                          <span className="text-[#5B6474]">—</span>
                        ) : row.punchCount === 1 ? (
                          <span className="text-[#5B6474]">1 punch</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => toggleExpand(row.id)}
                            className="px-2 py-0.5 rounded bg-[#FAF5EB] border border-[#EFE4CC] text-[11px] font-semibold text-[#0B2A5B] hover:border-[#E2B544] cursor-pointer"
                          >
                            {row.punchCount} punches {expandedRowIds[row.id] ? "▲" : "▼"}
                          </button>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <StatusBadge status={row.status} />
                      </td>
                    </tr>
                    {row.punchCount > 1 && expandedRowIds[row.id] && (
                      <tr className="bg-[#FAF7F2]/70">
                        <td colSpan={6} className="py-2 px-4 text-[11.5px] text-[#5B6474]">
                          <div className="flex flex-wrap gap-x-5 gap-y-1">
                            {row.punches.map((p, idx) => {
                              const dur = calculateDayWorkedMinutes([p], row.dateISO, todayISO);
                              return (
                                <span
                                  key={p.id}
                                  className="notranslate inline-flex flex-wrap items-center gap-1"
                                >
                                  <strong className="text-[#0B2A5B]">Punch #{idx + 1}:</strong>{" "}
                                  {p.checkInTime} – {p.checkOutTime} (
                                  {formatWorkedDuration(dur.totalMinutes, dur.isOngoing)})
                                  <CheckOutReasonBadge punch={p} />
                                </span>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
