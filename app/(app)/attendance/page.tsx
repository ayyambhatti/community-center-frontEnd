"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  Download,
  ExternalLink,
  FileText,
  History,
  MapPin,
  RefreshCw,
  Search,
  Users,
  X,
  ArrowRight,
  Bell,
  Calendar,
} from "lucide-react";
import { useDashboard } from "@/lib/context/DashboardContext";
import { type SessionLocationPingResult, type StaffAttendanceLogEntry } from "@/lib/mock/dashboard";
import PageShell from "@/components/common/PageShell";
import StatusBadge from "@/components/common/StatusBadge";
import AttendanceHistorySection, {
  CheckOutReasonBadge,
  enumerateDatesDesc,
  formatAttendanceDayTitle,
  shiftDateISO,
} from "@/components/features/AttendanceHistorySection";
import {
  buildConsolidatedDayEntries,
  buildTrackedStaffRoster,
  calculateDayWorkedMinutes,
  type DailyAttendanceEntry,
  formatWorkedDuration,
  getCheckOutReasonMeta,
  matchesRosterPerson,
  type RosterPerson,
} from "@/lib/utils/attendance";
import {
  formatShortDate,
  getIstTimeLabel,
  getTodayISO,
  sortAttendancePunchesNewestFirst,
} from "@/lib/utils/bookings";
import {
  CENTRE_COORDINATES,
  GEOFENCE_RADIUS_METERS,
  calculateBearingRadians,
  calculateDistanceMeters,
  formatDistanceMeters,
  formatPingResultMessage,
  isWithinGeofence,
} from "@/lib/utils/geofence";

type AttendanceFilterMode = "date" | "month" | "range" | "all";
type StatusFilter = "All" | "Present" | "Late" | "On Leave" | "Absent";
type GeoStatus = "checking" | "verified" | "outside" | "denied" | "unavailable";

interface GeoReadingState {
  status: GeoStatus;
  distanceMeters: number | null;
  accuracyMeters: number | null;
  latitude: number | null;
  longitude: number | null;
  bearingRad: number;
  message: string;
}

function readBrowserGeolocation(
  targetLat: number = CENTRE_COORDINATES.latitude,
  targetLon: number = CENTRE_COORDINATES.longitude,
  radiusMeters: number = GEOFENCE_RADIUS_METERS
): Promise<GeoReadingState> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      resolve({
        status: "unavailable",
        distanceMeters: null,
        accuracyMeters: null,
        latitude: null,
        longitude: null,
        bearingRad: 0.78,
        message: "Browser GPS is unavailable on this device.",
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const accuracyMeters = Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : null;
        const distanceMeters = calculateDistanceMeters(lat, lon, targetLat, targetLon);
        const bearingRad = calculateBearingRadians(targetLat, targetLon, lat, lon);
        const verified = isWithinGeofence(distanceMeters, radiusMeters);
        resolve({
          status: verified ? "verified" : "outside",
          distanceMeters,
          accuracyMeters,
          latitude: lat,
          longitude: lon,
          bearingRad,
          message: verified
            ? `Location verified · ${formatDistanceMeters(distanceMeters)} from centre`
            : `Outside geo-fence · ${formatDistanceMeters(distanceMeters)} from centre (limit ${radiusMeters} m)`,
        });
      },
      (err) => {
        const denied = err.code === err.PERMISSION_DENIED;
        resolve({
          status: denied ? "denied" : "unavailable",
          distanceMeters: null,
          accuracyMeters: null,
          latitude: null,
          longitude: null,
          bearingRad: 0.78,
          message: denied
            ? "Location permission denied — enable GPS to check in."
            : "Unable to get GPS fix — move outdoors and retry.",
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 8000,
      }
    );
  });
}

function exportAttendanceCsv(rows: DailyAttendanceEntry[]) {
  const csvRows = [
    ["Date", "Staff Name", "Role", "Punch In", "Punch Out", "Punch Out Reason", "Total Hours", "Punches", "Geo Verified", "Latitude", "Longitude", "Status"],
    ...rows.map((r) => [
      formatShortDate(r.dateISO),
      r.name,
      r.roleTitle,
      r.checkInTime,
      r.checkOutTime,
      getCheckOutReasonMeta(r)?.label || "",
      r.workedHoursLabel,
      String(r.punchCount),
      r.status === "Absent" ? "Absent" : r.geoVerified ? "Verified" : "No",
      r.latitude !== null && r.latitude !== undefined ? String(r.latitude) : "",
      r.longitude !== null && r.longitude !== undefined ? String(r.longitude) : "",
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
  link.download = "attendance-export.csv";
  link.click();
  URL.revokeObjectURL(url);
}

function LivePingBanner({
  banner,
  onSignOut,
  onDismiss,
}: {
  banner: { key: string; name: string; result: SessionLocationPingResult };
  onSignOut: (sid: string, key: string, name: string) => void;
  onDismiss: () => void;
}) {
  return (
    <div
      className={`rounded-xl border px-3.5 py-2.5 text-[12px] flex flex-wrap items-center justify-between gap-2 ${banner.result.autoClosedNow || banner.result.insidePremises === true
          ? "bg-[#ECFDF5] border-[#BBF7D0] text-[#15803D]"
          : banner.result.insidePremises === false
            ? "bg-red-50 border-red-200 text-[#C62828]"
            : "bg-amber-50 border-amber-200 text-amber-900"
        }`}
    >
      <div className="min-w-0 space-y-0.5">
        <div className="font-semibold">
          {formatPingResultMessage(banner.result, banner.name)}
        </div>
        {banner.result.latitude !== null &&
          banner.result.latitude !== undefined &&
          banner.result.longitude !== null &&
          banner.result.longitude !== undefined && (
            <a
              href={`https://maps.google.com/?q=${banner.result.latitude},${banner.result.longitude}`}
              target="_blank"
              rel="noreferrer"
              className="notranslate inline-flex items-center gap-1 text-[11.5px] font-mono font-bold text-[#2563EB] hover:underline"
            >
              <MapPin className="w-3 h-3" />
              <span>
                Lat {Number(banner.result.latitude).toFixed(5)}, Lon{" "}
                {Number(banner.result.longitude).toFixed(5)}
              </span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {banner.result.ok &&
          !banner.result.autoClosedNow &&
          banner.result.sessionId && (
            <button
              type="button"
              onClick={() =>
                onSignOut(banner.result.sessionId as string, banner.key, banner.name)
              }
              className="px-2.5 py-1 rounded-lg bg-[#991B1B] text-white text-[11px] font-bold cursor-pointer"
            >
              Sign Out &amp; Close Punch
            </button>
          )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss location check"
          className="p-1 rounded hover:bg-black/5 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export default function AttendancePage() {
  const {
    role,
    userId,
    userName,
    users,
    myAttendance,
    staffAttendance,
    staffAttendanceLogs,
    staffLeaveRequests,
    notifications,
    systemSettings,
    pingSessionLocation,
    applyLeave,
    decideApproval,
    revokeSession,
  } = useDashboard();
  const isAdmin = role === "admin";
  const targetLat = systemSettings.geofenceLatitude;
  const targetLon = systemSettings.geofenceLongitude;
  const radiusMeters = systemSettings.geofenceRadiusMeters;

  const todayISO = getTodayISO();
  const currentMonth = todayISO.slice(0, 7);

  const [clockText, setClockText] = useState(() => getIstTimeLabel());
  const [expandedPunchIds, setExpandedPunchIds] = useState<Record<string, boolean>>({});
  const [selectedHistoryPerson, setSelectedHistoryPerson] = useState<RosterPerson | null>(null);
  const togglePunchDetails = useCallback((rowId: string) => {
    setExpandedPunchIds((prev) => ({ ...prev, [rowId]: !prev[rowId] }));
  }, []);
  const [geoReading, setGeoReading] = useState<GeoReadingState>({
    status: "checking",
    distanceMeters: null,
    accuracyMeters: null,
    latitude: null,
    longitude: null,
    bearingRad: 0.78,
    message: "Checking live GPS location...",
  });
  const [pingBusyKey, setPingBusyKey] = useState<string | null>(null);
  const [livePingBanner, setLivePingBanner] = useState<{
    key: string;
    name: string;
    result: SessionLocationPingResult;
  } | null>(null);

  // Leave application state
  const [leaveDate, setLeaveDate] = useState(todayISO);
  const [leaveEndDate, setLeaveEndDate] = useState(todayISO);
  const [showMultiDayLeave, setShowMultiDayLeave] = useState(false);
  const [leaveReason, setLeaveReason] = useState("");
  const [leaveSubmitting, setLeaveSubmitting] = useState(false);
  const [leaveFeedback, setLeaveFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [leaveDecisionBusyId, setLeaveDecisionBusyId] = useState<string | null>(null);

  const handleSignOutFromPingBanner = useCallback(
    async (sid: string, key: string, name: string) => {
      const res = await revokeSession(sid);
      if (res.ok) {
        setLivePingBanner({
          key,
          name,
          result: {
            ok: true,
            autoClosedNow: true,
            message: `Signed out ${name}'s session & closed their open punch.`,
          },
        });
      }
    },
    [revokeSession]
  );

  const handlePingStaffLocation = useCallback(
    async (person: RosterPerson) => {
      const target = person.userId || person.staffId;
      if (!target || pingBusyKey) return;
      setPingBusyKey(person.key);
      const result = await pingSessionLocation(target);
      setPingBusyKey(null);
      setLivePingBanner({ key: person.key, name: person.name, result });
    },
    [pingBusyKey, pingSessionLocation]
  );

  // Admin calendar & search filters
  const [filterMode, setFilterMode] = useState<AttendanceFilterMode>("date");
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [fromDate, setFromDate] = useState(todayISO);
  const [toDate, setToDate] = useState(todayISO);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const updateClock = () => {
      setClockText(getIstTimeLabel());
    };
    const timer = setInterval(updateClock, 15000);
    const immediate = setTimeout(updateClock, 0);
    return () => {
      clearInterval(timer);
      clearTimeout(immediate);
    };
  }, []);

  useEffect(() => {
    let active = true;
    readBrowserGeolocation(targetLat, targetLon, radiusMeters).then((reading) => {
      if (active) setGeoReading(reading);
    });
    return () => {
      active = false;
    };
  }, [targetLat, targetLon, radiusMeters]);

  const handleRefreshGps = useCallback(async () => {
    setGeoReading((prev) => ({
      ...prev,
      status: "checking",
      message: "Refreshing GPS location...",
    }));
    const reading = await readBrowserGeolocation(targetLat, targetLon, radiusMeters);
    setGeoReading(reading);
  }, [targetLat, targetLon, radiusMeters]);

  // Use live backend attendance logs directly (avoid falling back to demo mock rows)
  const allAttendanceLogs = useMemo<StaffAttendanceLogEntry[]>(() => {
    return staffAttendanceLogs;
  }, [staffAttendanceLogs]);

  // Active non-Admin staff roster for automatic Absent generation when no punch occurs
  const trackedStaffRoster = useMemo<RosterPerson[]>(() => {
    return buildTrackedStaffRoster(users, staffAttendance, allAttendanceLogs);
  }, [users, staffAttendance, allAttendanceLogs]);

  const logsByDate = useMemo(() => {
    const map = new Map<string, StaffAttendanceLogEntry[]>();
    for (const log of allAttendanceLogs) {
      const list = map.get(log.dateISO) || [];
      list.push(log);
      map.set(log.dateISO, list);
    }
    return map;
  }, [allAttendanceLogs]);

  // Build date-wise consolidated rows + automatic Absent entries for dates with no punch
  const dateConsolidatedLogs = useMemo<DailyAttendanceEntry[]>(() => {
    // 1. Determine dates in scope for the selected calendar filter
    let targetDates: string[] = [];
    if (filterMode === "date") {
      if (selectedDate) targetDates = [selectedDate];
    } else if (filterMode === "month") {
      if (selectedMonth) {
        const [yStr, mStr] = selectedMonth.split("-");
        const y = Number(yStr);
        const m = Number(mStr);
        if (y && m) {
          const lastDay = new Date(y, m, 0).getDate();
          const monthStart = `${selectedMonth}-01`;
          const monthEnd = `${selectedMonth}-${String(lastDay).padStart(2, "0")}`;
          const cappedEnd = monthEnd > todayISO ? todayISO : monthEnd;
          const dateSet = new Set(
            monthStart <= cappedEnd ? enumerateDatesDesc(monthStart, cappedEnd, 31) : []
          );
          for (const l of allAttendanceLogs) {
            if (l.dateISO >= monthStart && l.dateISO <= monthEnd) {
              dateSet.add(l.dateISO);
            }
          }
          targetDates = Array.from(dateSet).sort((a, b) => b.localeCompare(a));
        }
      }
    } else if (filterMode === "range") {
      if (fromDate && toDate) {
        const cappedEnd = toDate > todayISO ? todayISO : toDate;
        const dateSet = new Set(
          fromDate <= cappedEnd ? enumerateDatesDesc(fromDate, cappedEnd, 62) : []
        );
        for (const l of allAttendanceLogs) {
          if (l.dateISO >= fromDate && l.dateISO <= toDate) {
            dateSet.add(l.dateISO);
          }
        }
        targetDates = Array.from(dateSet).sort((a, b) => b.localeCompare(a));
      }
    } else {
      const uniqueSet = new Set(allAttendanceLogs.map((l) => l.dateISO));
      uniqueSet.add(todayISO);
      targetDates = Array.from(uniqueSet).sort((a, b) => b.localeCompare(a));
    }

    const result: DailyAttendanceEntry[] = [];
    for (const dISO of targetDates) {
      result.push(
        ...buildConsolidatedDayEntries(logsByDate.get(dISO) || [], dISO, todayISO, trackedStaffRoster)
      );
    }
    return result;
  }, [
    allAttendanceLogs,
    logsByDate,
    filterMode,
    fromDate,
    selectedDate,
    selectedMonth,
    toDate,
    todayISO,
    trackedStaffRoster,
  ]);

  // Search filtered logs for Admin
  const calendarFilteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dateConsolidatedLogs.filter((entry) => {
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.roleTitle.toLowerCase().includes(q) ||
        formatShortDate(entry.dateISO).toLowerCase().includes(q)
      );
    });
  }, [dateConsolidatedLogs, searchQuery]);

  const adminStatusCounts = useMemo(() => {
    return {
      All: calendarFilteredLogs.length,
      Present: calendarFilteredLogs.filter((e) => e.status === "Present").length,
      Late: calendarFilteredLogs.filter((e) => e.status === "Late").length,
      "On Leave": calendarFilteredLogs.filter((e) => e.status === "On Leave").length,
      Absent: calendarFilteredLogs.filter((e) => e.status === "Absent").length,
    };
  }, [calendarFilteredLogs]);

  const adminVisibleLogs = useMemo(() => {
    if (statusFilter === "All") return calendarFilteredLogs;
    return calendarFilteredLogs.filter((e) => e.status === statusFilter);
  }, [calendarFilteredLogs, statusFilter]);

  const adminDateGroups = useMemo(() => {
    const groups = new Map<string, DailyAttendanceEntry[]>();
    for (const row of adminVisibleLogs) {
      const list = groups.get(row.dateISO) || [];
      list.push(row);
      groups.set(row.dateISO, list);
    }
    return Array.from(groups.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dateISO, entries]) => ({
        dateISO,
        entries,
        presentCount: entries.filter((e) => e.status === "Present").length,
        lateCount: entries.filter((e) => e.status === "Late").length,
        onLeaveCount: entries.filter((e) => e.status === "On Leave").length,
        absentCount: entries.filter((e) => e.status === "Absent").length,
      }));
  }, [adminVisibleLogs]);

  // Admin quick-overview roster: all users requiring attendance + today's/period summary
  const adminStaffDirectory = useMemo(() => {
    const referenceDateISO = filterMode === "date" && selectedDate ? selectedDate : todayISO;
    const referenceDayRows = buildConsolidatedDayEntries(
      logsByDate.get(referenceDateISO) || [],
      referenceDateISO,
      todayISO,
      trackedStaffRoster
    );

    const rosterMap = new Map<string, RosterPerson>();
    for (const p of trackedStaffRoster) {
      rosterMap.set(p.key, p);
    }
    for (const row of dateConsolidatedLogs) {
      const key = row.name.trim().toLowerCase();
      if (!rosterMap.has(key)) {
        rosterMap.set(key, {
          key,
          staffId: row.staffId,
          userId: row.userId,
          name: row.name,
          roleTitle: row.roleTitle,
        });
      }
    }

    const q = searchQuery.trim().toLowerCase();

    return Array.from(rosterMap.values())
      .map((person) => {
        const refEntry = referenceDayRows.find((r) => matchesRosterPerson(r, person));
        const periodEntries = dateConsolidatedLogs.filter((r) => matchesRosterPerson(r, person));
        const presentDays = periodEntries.filter(
          (r) => r.status === "Present" || r.status === "Late"
        ).length;
        const lateDays = periodEntries.filter((r) => r.status === "Late").length;
        const onLeaveDays = periodEntries.filter((r) => r.status === "On Leave").length;
        let totalMinutes = 0;
        let hasDur = false;
        let hasOngoing = false;
        for (const r of periodEntries) {
          if (r.workedMinutes !== null) {
            totalMinutes += r.workedMinutes;
            hasDur = true;
          }
          if (r.isOngoing) hasOngoing = true;
        }

        const currentStatus: "Present" | "Late" | "Absent" | "On Leave" =
          refEntry?.status || "Absent";

        return {
          person,
          currentStatus,
          checkInTime: refEntry?.checkInTime || "—",
          checkOutTime: refEntry?.checkOutTime || "—",
          workedHoursLabel: refEntry?.workedHoursLabel || "—",
          punchCount: refEntry?.punchCount || 0,
          geoVerified: refEntry?.geoVerified || false,
          presentDays,
          lateDays,
          onLeaveDays,
          totalDays: periodEntries.length,
          periodHoursLabel: hasDur ? formatWorkedDuration(totalMinutes, hasOngoing) : "0m",
        };
      })
      .filter((item) => {
        if (q) {
          const matchesQ =
            item.person.name.toLowerCase().includes(q) ||
            item.person.roleTitle.toLowerCase().includes(q);
          if (!matchesQ) return false;
        }
        if (statusFilter !== "All" && item.currentStatus !== statusFilter) {
          return false;
        }
        return true;
      });
  }, [
    filterMode,
    selectedDate,
    todayISO,
    logsByDate,
    trackedStaffRoster,
    dateConsolidatedLogs,
    searchQuery,
    statusFilter,
  ]);

  const myRosterPerson = useMemo<RosterPerson>(() => {
    const matchedUser = users.find((u) => u.userId.toLowerCase() === userId.toLowerCase());
    const resolvedName =
      matchedUser?.name ||
      userName ||
      (role === "admin" ? "Trustee / Admin" : "Centre Manager");
    const resolvedRole =
      matchedUser?.role || (role === "admin" ? "Admin" : "Manager");
    return {
      key: resolvedName.trim().toLowerCase(),
      staffId: matchedUser?.id || `st-${userId}`,
      userId,
      name: resolvedName,
      roleTitle: resolvedRole,
    };
  }, [users, userId, userName, role]);

  const myTodayLogs = useMemo<StaffAttendanceLogEntry[]>(() => {
    return (logsByDate.get(todayISO) || []).filter(
      (l) =>
        (l.userId && l.userId.toLowerCase() === userId.toLowerCase()) ||
        l.staffId === `st-${userId}` ||
        l.staffId === userId ||
        (userName && l.name.toLowerCase() === userName.toLowerCase())
    );
  }, [logsByDate, todayISO, userId, userName]);

  const myTodayPunches = useMemo<StaffAttendanceLogEntry[]>(() => {
    const workPunches = myTodayLogs.filter((l) => l.status !== "On Leave");
    return [...sortAttendancePunchesNewestFirst(workPunches)].reverse();
  }, [myTodayLogs]);

  const myTodaySummary = useMemo(() => {
    const isTodayOnLeave =
      myTodayPunches.length === 0 && myTodayLogs.some((l) => l.status === "On Leave");
    if (isTodayOnLeave) {
      return {
        status: "On Leave" as const,
        hoursLabel: "On Leave",
      };
    }
    const { totalMinutes, isOngoing } = calculateDayWorkedMinutes(
      myTodayPunches,
      todayISO,
      todayISO
    );
    const hasLate = myTodayPunches.some((p) => p.status === "Late");
    const status: "Present" | "Late" | "Absent" | "On Leave" =
      myTodayPunches.length === 0 ? "Absent" : hasLate ? "Late" : "Present";
    return {
      status,
      hoursLabel: formatWorkedDuration(totalMinutes, isOngoing),
    };
  }, [myTodayLogs, myTodayPunches, todayISO]);

  const myLeaveRequests = useMemo(
    () =>
      staffLeaveRequests.filter(
        (lr) =>
          (lr.userId && lr.userId.toLowerCase() === userId.toLowerCase()) ||
          lr.staffId === `st-${userId}` ||
          lr.staffId === myRosterPerson.staffId ||
          lr.name.trim().toLowerCase() === myRosterPerson.name.trim().toLowerCase()
      ),
    [staffLeaveRequests, userId, myRosterPerson.staffId, myRosterPerson.name]
  );

  const handleSubmitLeaveApplication = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!leaveDate || leaveSubmitting) return;
      const effectiveEnd = showMultiDayLeave && leaveEndDate ? leaveEndDate : leaveDate;
      setLeaveFeedback(null);
      setLeaveSubmitting(true);
      const res = await applyLeave({
        leaveDateISO: leaveDate,
        endDateISO: effectiveEnd,
        reason: leaveReason.trim() || undefined,
      });
      setLeaveSubmitting(false);
      if (res.ok) {
        setLeaveReason("");
        setShowMultiDayLeave(false);
        setLeaveEndDate(leaveDate);
        setLeaveFeedback({
          ok: true,
          text: isAdmin
            ? "Leave recorded and reflected in attendance status."
            : "Leave application submitted for Admin approval.",
        });
      } else {
        setLeaveFeedback({
          ok: false,
          text: res.message || "Could not submit leave application.",
        });
      }
    },
    [leaveDate, leaveEndDate, showMultiDayLeave, leaveReason, leaveSubmitting, applyLeave, isAdmin]
  );

  const modalInitialRange = useMemo(() => {
    if (filterMode === "range") {
      return { preset: "custom" as const, from: fromDate, to: toDate };
    }
    if (filterMode === "month" && selectedMonth) {
      const [yStr, mStr] = selectedMonth.split("-");
      const lastDay = new Date(Number(yStr), Number(mStr), 0).getDate();
      const endISO = `${selectedMonth}-${String(lastDay).padStart(2, "0")}`;
      return {
        preset: (selectedMonth === currentMonth ? "month" : "custom") as "month" | "custom",
        from: `${selectedMonth}-01`,
        to: endISO > todayISO ? todayISO : endISO,
      };
    }
    if (filterMode === "all") {
      return { preset: "all" as const, from: `${currentMonth}-01`, to: todayISO };
    }
    const baseMonth = selectedDate ? selectedDate.slice(0, 7) : currentMonth;
    return {
      preset: (baseMonth === currentMonth ? "month" : "custom") as "month" | "custom",
      from: `${baseMonth}-01`,
      to: selectedDate && selectedDate <= todayISO ? selectedDate : todayISO,
    };
  }, [filterMode, fromDate, toDate, selectedMonth, currentMonth, todayISO, selectedDate]);

  const adminMetrics = useMemo(() => {
    const uniqueDays = new Set(calendarFilteredLogs.map((e) => e.dateISO)).size;
    const totalRecords = calendarFilteredLogs.length;
    const attended = adminStatusCounts.Present + adminStatusCounts.Late;
    const avgPct = totalRecords > 0 ? Math.round((attended / totalRecords) * 100) : 0;
    return {
      workingDays: uniqueDays,
      avgPct,
      lateCount: adminStatusCounts.Late,
    };
  }, [calendarFilteredLogs, adminStatusCounts]);

  const attendanceAdminAlerts = useMemo(
    () => notifications.filter((n) => n.category === "Attendance"),
    [notifications]
  );

  const periodLabel = useMemo(() => {
    if (filterMode === "date" && selectedDate) return formatShortDate(selectedDate);
    if (filterMode === "month" && selectedMonth) {
      const [y, m] = selectedMonth.split("-");
      const dt = new Date(Number(y), Number(m) - 1, 1);
      return Number.isNaN(dt.getTime())
        ? selectedMonth
        : dt.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    }
    if (filterMode === "range") {
      if (fromDate && toDate) return `${formatShortDate(fromDate)} – ${formatShortDate(toDate)}`;
      if (fromDate) return `From ${formatShortDate(fromDate)}`;
      if (toDate) return `Until ${formatShortDate(toDate)}`;
    }
    return "All Recorded Days";
  }, [filterMode, selectedDate, selectedMonth, fromDate, toDate]);

  // Manager / Today's consolidated staff entries & current-month metrics
  const managerTodayLogs = useMemo<DailyAttendanceEntry[]>(() => {
    return buildConsolidatedDayEntries(
      logsByDate.get(todayISO) || [],
      todayISO,
      todayISO,
      trackedStaffRoster
    );
  }, [logsByDate, todayISO, trackedStaffRoster]);

  const todayCounts = useMemo(() => {
    const present = managerTodayLogs.filter((s) => s.status === "Present").length;
    const late = managerTodayLogs.filter((s) => s.status === "Late").length;
    const absent = managerTodayLogs.filter((s) => s.status === "Absent").length;
    const totalStaff = managerTodayLogs.length;
    const avgPct = totalStaff > 0 ? Math.round(((present + late) / totalStaff) * 100) : 0;
    return { present, late, absent, avgPct };
  }, [managerTodayLogs]);

  const managerMonthMetrics = useMemo(() => {
    const [yStr, mStr] = currentMonth.split("-");
    const dt = new Date(Number(yStr), Number(mStr) - 1, 1);
    const monthLabel = Number.isNaN(dt.getTime())
      ? currentMonth
      : dt.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

    const monthDatesSet = new Set<string>();
    for (const log of allAttendanceLogs) {
      if (log.dateISO.startsWith(currentMonth)) {
        monthDatesSet.add(log.dateISO);
      }
    }
    if (monthDatesSet.size === 0) {
      monthDatesSet.add(todayISO);
    }

    const monthRows: DailyAttendanceEntry[] = [];
    for (const dISO of monthDatesSet) {
      monthRows.push(
        ...buildConsolidatedDayEntries(logsByDate.get(dISO) || [], dISO, todayISO, trackedStaffRoster)
      );
    }

    const attended = monthRows.filter((e) => e.status === "Present" || e.status === "Late").length;
    const lateCount = monthRows.filter((e) => e.status === "Late").length;
    const avgPct = monthRows.length > 0 ? Math.round((attended / monthRows.length) * 100) : 0;

    return {
      monthLabel,
      workingDays: monthDatesSet.size,
      avgPct,
      lateCount,
    };
  }, [currentMonth, allAttendanceLogs, logsByDate, todayISO, trackedStaffRoster]);

  // Visual dot position inside/outside the 64px radar radius
  const radarDotOffset = useMemo(() => {
    if (geoReading.distanceMeters === null) {
      return { x: 14, y: 14 };
    }
    const maxVisualRadius = 60;
    const fenceCircleRadius = 56;
    const normalized =
      geoReading.distanceMeters <= radiusMeters
        ? (geoReading.distanceMeters / Math.max(1, radiusMeters)) * (fenceCircleRadius - 12)
        : fenceCircleRadius +
        Math.min(
          maxVisualRadius - fenceCircleRadius + 16,
          8 + Math.log10(Math.max(1, geoReading.distanceMeters - radiusMeters)) * 6
        );
    return {
      x: Math.round(Math.sin(geoReading.bearingRad) * normalized),
      y: Math.round(-Math.cos(geoReading.bearingRad) * normalized),
    };
  }, [geoReading.distanceMeters, geoReading.bearingRad, radiusMeters]);

  const isGeoVerified = geoReading.status === "verified";
  const isGeoChecking = geoReading.status === "checking";

  const statusBannerStyle = isGeoVerified
    ? "bg-[#ECFDF5] border-[#BBF7D0] text-[#15803D]"
    : isGeoChecking
      ? "bg-[#FEF9C3]/70 border-[#FDE047] text-[#854D0E]"
      : "bg-[#FEF2F2] border-[#FECACA] text-[#C62828]";

  const myAttendanceCard = (
    <section className="bg-white rounded-2xl border border-[#EFE4CC] p-5 flex flex-col justify-between gap-4 shadow-2xs">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 style={{ color: "#0B2A5B", fontSize: "16.5px", fontWeight: 700 }}>My Attendance</h2>
            <StatusBadge status={myTodaySummary.status} />
          </div>
          <span className="text-[12.5px] font-medium text-[#5B6474]">
            {radiusMeters} m Geo-fence
          </span>
        </div>

        <div className="notranslate text-[34px] font-extrabold text-[#0B2A5B] tracking-tight leading-none">
          {clockText}
        </div>

        {/* Live Geo-fence Radar Preview */}
        <div className="relative h-48 rounded-2xl bg-[#EEF2EB] border border-[#D5DEC8] overflow-hidden flex items-center justify-center">
          <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 gap-2 p-2 pointer-events-none opacity-45">
            <div className="bg-white/80 rounded-lg" />
            <div className="bg-white/80 rounded-lg" />
            <div className="bg-white/80 rounded-lg" />
            <div className="bg-white/80 rounded-lg" />
            <div className="bg-white/80 rounded-lg" />
            <div className="bg-white/80 rounded-lg" />
            <div className="bg-white/80 rounded-lg" />
            <div className="bg-white/80 rounded-lg" />
            <div className="bg-white/80 rounded-lg" />
          </div>

          <a
            href={CENTRE_COORDINATES.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="absolute top-2.5 left-3 px-2 py-1 rounded-lg bg-white/95 border border-[#D5DEC8] text-[10.5px] font-semibold text-[#0B2A5B] inline-flex items-center gap-1 hover:border-[#E2B544] shadow-2xs z-10"
          >
            <Crosshair className="w-3 h-3 text-[#C9971C]" />
            <span>{CENTRE_COORDINATES.plusCode}</span>
            <ExternalLink className="w-2.5 h-2.5 text-[#5B6474]" />
          </a>

          <button
            type="button"
            onClick={handleRefreshGps}
            disabled={isGeoChecking}
            className="absolute top-2.5 right-3 px-2.5 py-1 rounded-lg bg-white/95 border border-[#D5DEC8] text-[11px] font-bold text-[#0B2A5B] inline-flex items-center gap-1 hover:border-[#E2B544] cursor-pointer disabled:opacity-60 shadow-2xs z-10"
          >
            <RefreshCw className={`w-3 h-3 ${isGeoChecking ? "animate-spin" : ""}`} />
            <span>Refresh GPS</span>
          </button>

          <div
            className={`relative w-32 h-32 rounded-full border-2 border-dashed flex items-center justify-center transition-colors ${isGeoVerified
                ? "border-[#15803D] bg-[#15803D]/10"
                : isGeoChecking
                  ? "border-[#C9971C] bg-[#C9971C]/10"
                  : "border-[#C62828] bg-[#C62828]/10"
              }`}
          >
            <div
              title={CENTRE_COORDINATES.dmsLabel}
              className="w-9 h-6 rounded-md bg-[#0B2A5B] shadow-sm flex items-center justify-center text-[9px] font-bold text-[#F4CF6A]"
            >
              HALL
            </div>

            {geoReading.distanceMeters !== null && (
              <span
                style={{
                  transform: `translate(${radarDotOffset.x}px, ${radarDotOffset.y}px)`,
                }}
                className={`w-4 h-4 rounded-full border-2 border-white shadow-md absolute transition-transform duration-300 ${isGeoVerified ? "bg-[#E2B544]" : "bg-[#C62828]"
                  }`}
                title={geoReading.message}
              />
            )}
          </div>

          <div className="absolute bottom-2.5 left-3 px-2.5 py-1 rounded-lg bg-white/95 border border-[#D5DEC8] text-[11px] font-bold text-[#0B2A5B] shadow-2xs">
            Geo-fence: {radiusMeters} m around centre
          </div>

          {geoReading.accuracyMeters !== null && (
            <div className="absolute bottom-2.5 right-3 px-2 py-0.5 rounded-md bg-white/90 border border-[#D5DEC8] text-[10px] font-semibold text-[#5B6474]">
              GPS ±{geoReading.accuracyMeters} m
            </div>
          )}
        </div>

        <div
          className={`px-3.5 py-2.5 rounded-xl border text-[12.5px] font-bold flex items-center gap-2 ${statusBannerStyle}`}
        >
          <MapPin className="w-4 h-4 shrink-0" />
          <span className="leading-snug">{geoReading.message}</span>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="p-3 rounded-xl bg-[#FAF7F2] border border-[#EFE4CC]">
            <div className="text-[11px] text-[#5B6474]">Punch In</div>
            <div className="notranslate text-[15px] font-bold text-[#0B2A5B] mt-0.5">
              {myAttendance.checkInTime || "Not yet"}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#FAF7F2] border border-[#EFE4CC]">
            <div className="text-[11px] text-[#5B6474]">Punch Out</div>
            <div className="notranslate text-[15px] font-bold text-[#0B2A5B] mt-0.5">
              {myAttendance.checkOutTime || "—"}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#FAF5EB] border border-[#EFE4CC]">
            <div className="text-[11px] text-[#5B6474]">Today Hours</div>
            <div className="notranslate text-[15px] font-bold text-[#0B2A5B] mt-0.5">
              {myTodaySummary.hoursLabel}
            </div>
          </div>
        </div>
        {myTodayPunches.length > 1 && (
          <div className="rounded-xl bg-[#FAF5EB] border border-[#EFE4CC] px-3 py-2 text-[11.5px] text-[#0B2A5B] space-y-1">
            <div className="font-bold">Today&apos;s Punches ({myTodayPunches.length})</div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[#5B6474]">
              {myTodayPunches.map((p, idx) => (
                <span key={p.id} className="notranslate inline-flex flex-wrap items-center gap-1">
                  #{idx + 1}: {p.checkInTime} – {p.checkOutTime}
                  <CheckOutReasonBadge punch={p} />
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="rounded-xl bg-[#FAF7F2] border border-[#EFE4CC] px-3.5 py-2.5 text-[12px] text-[#5B6474] text-center leading-relaxed">
        Attendance is tracked automatically: <strong className="text-[#0B2A5B]">Sign In</strong> counts as Punch In, and <strong className="text-[#0B2A5B]">Sign Out</strong> (or 15-min off-premises auto-logout) counts as Punch Out.
      </div>
    </section>
  );

  return (
    <PageShell hideHeader>
      <div className="space-y-5">
        {/* Heading */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[12px] font-medium text-[#5B6474]">
              {isAdmin
                ? "Admin · Staff attendance register, calendar filters & reports"
                : "Auto-tracked via Sign In & Sign Out"}
            </div>
            <h1 style={{ color: "#0B2A5B", fontSize: "23px", fontWeight: 700 }}>Attendance</h1>
          </div>
        </div>

        {/* ADMIN FULL REGISTER VIEW (Desktop & Mobile) */}
        {isAdmin ? (
          <div className="space-y-4">
            {/* Active Geo-fence Summary & Admin Geo-fence Alerts */}
            <div className="bg-white rounded-2xl border border-[#EFE4CC] p-4 space-y-3 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#BBF7D0] text-[#15803D] text-[12px] font-bold">
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>Geo-fence Active: {radiusMeters} m</span>
                  </span>
                  <a
                    href={CENTRE_COORDINATES.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#0B2A5B] hover:underline"
                  >
                    <span>
                      {CENTRE_COORDINATES.dmsLabel} · {CENTRE_COORDINATES.plusCode}
                    </span>
                    <ExternalLink className="w-3 h-3 text-[#C9971C]" />
                  </a>
                </div>

                <Link
                  href="/notifications"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAF5EB] border border-[#EFE4CC] text-[12px] font-bold text-[#0B2A5B] hover:border-[#E2B544]"
                >
                  <Bell className="w-3.5 h-3.5 text-[#C9971C]" />
                  <span>All Admin Alerts</span>
                  {attendanceAdminAlerts.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-[#DC2626] text-white text-[10.5px]">
                      {attendanceAdminAlerts.filter((a) => a.unread).length || attendanceAdminAlerts.length}
                    </span>
                  )}
                </Link>
              </div>

              {attendanceAdminAlerts.length > 0 && (
                <div className="pt-2.5 border-t border-[#F1ECE1] space-y-2">
                  <div className="text-[11.5px] font-bold text-[#5B6474] uppercase tracking-wide">
                    Recent Geo-fence &amp; Attendance Alerts
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {attendanceAdminAlerts.slice(0, 4).map((alert) => (
                      <div
                        key={alert.id}
                        className={`rounded-xl border px-3 py-2 text-[12px] ${alert.title.toLowerCase().includes("outside") ||
                            alert.title.toLowerCase().includes("blocked")
                            ? "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
                            : "bg-[#FAF7F2] border-[#EFE4CC] text-[#14213D]"
                          }`}
                      >
                        <div className="font-bold">{alert.title}</div>
                        <div className="text-[11px] opacity-85 mt-0.5">{alert.detail}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Calendar + Search Filter Bar */}
            <div className="bg-white rounded-2xl border border-[#EFE4CC] p-4 space-y-3 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#0B2A5B] mr-1">
                    <Calendar className="w-4 h-4 text-[#C9971C]" />
                    <span>Calendar Filter:</span>
                  </span>
                  {(
                    [
                      { id: "date", label: "Date" },
                      { id: "month", label: "Month" },
                      { id: "range", label: "Range" },
                      { id: "all", label: "All Days" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFilterMode(opt.id)}
                      className={`px-3 py-1.5 rounded-lg text-[12px] font-bold cursor-pointer border transition-all ${filterMode === opt.id
                          ? "bg-[#0B2A5B] text-white border-[#0B2A5B]"
                          : "bg-[#FAF7F2] text-[#14213D] border-[#EFE4CC] hover:border-[#E2B544]"
                        }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {filterMode !== "all" && (
                  <div className="flex flex-wrap items-center gap-2">
                    {filterMode === "date" && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedDate((prev) => shiftDateISO(prev, -1))}
                          aria-label="Previous day"
                          title="Previous day"
                          className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[#E5D9BF] bg-[#FAF7F2] text-[#0B2A5B] hover:border-[#E2B544] cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <input
                          type="date"
                          value={selectedDate}
                          onChange={(e) => setSelectedDate(e.target.value)}
                          aria-label="Select attendance date"
                          className="h-9 rounded-lg border border-[#E5D9BF] bg-[#FAF7F2] px-2.5 text-[12.5px] font-semibold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                        />
                        <button
                          type="button"
                          onClick={() => setSelectedDate((prev) => shiftDateISO(prev, 1))}
                          aria-label="Next day"
                          title="Next day"
                          className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[#E5D9BF] bg-[#FAF7F2] text-[#0B2A5B] hover:border-[#E2B544] cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                        {selectedDate !== shiftDateISO(todayISO, -1) && (
                          <button
                            type="button"
                            onClick={() => setSelectedDate(shiftDateISO(todayISO, -1))}
                            className="h-9 px-2.5 rounded-lg border border-[#E5D9BF] bg-white text-[12px] font-bold text-[#0B2A5B] hover:border-[#E2B544] cursor-pointer"
                          >
                            Yesterday
                          </button>
                        )}
                        {selectedDate !== todayISO && (
                          <button
                            type="button"
                            onClick={() => setSelectedDate(todayISO)}
                            className="h-9 px-2.5 rounded-lg bg-[#0B2A5B] text-[12px] font-bold text-white hover:bg-[#143B7B] cursor-pointer"
                          >
                            Today
                          </button>
                        )}
                      </div>
                    )}
                    {filterMode === "month" && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="month"
                          value={selectedMonth}
                          max={currentMonth}
                          onChange={(e) => setSelectedMonth(e.target.value)}
                          aria-label="Select attendance month"
                          className="h-9 rounded-lg border border-[#E5D9BF] bg-[#FAF7F2] px-2.5 text-[12.5px] font-semibold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                        />
                        {selectedMonth !== currentMonth && (
                          <button
                            type="button"
                            onClick={() => setSelectedMonth(currentMonth)}
                            className="h-9 px-2.5 rounded-lg bg-[#0B2A5B] text-[12px] font-bold text-white hover:bg-[#143B7B] cursor-pointer"
                          >
                            This Month
                          </button>
                        )}
                      </div>
                    )}
                    {filterMode === "range" && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="date"
                          value={fromDate}
                          onChange={(e) => setFromDate(e.target.value)}
                          aria-label="Attendance from date"
                          className="h-9 rounded-lg border border-[#E5D9BF] bg-[#FAF7F2] px-2 text-[12.5px] font-semibold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                        />
                        <span className="text-[12px] text-[#5B6474]">–</span>
                        <input
                          type="date"
                          value={toDate}
                          onChange={(e) => setToDate(e.target.value)}
                          aria-label="Attendance to date"
                          className="h-9 rounded-lg border border-[#E5D9BF] bg-[#FAF7F2] px-2 text-[12.5px] font-semibold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-[#F1ECE1]">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-[#5B6474] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search staff name or role..."
                    className="w-full h-9 pl-9 pr-8 rounded-lg border border-[#E5D9BF] bg-[#FAF7F2] text-[13px] text-[#14213D] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5B6474] hover:text-[#0B2A5B] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(["All", "Present", "Late", "On Leave", "Absent"] as const).map((status) => {
                    const active = statusFilter === status;
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setStatusFilter(status)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold cursor-pointer border transition-all ${active
                            ? "bg-[#0B2A5B] text-white border-[#0B2A5B]"
                            : "bg-white text-[#14213D] border-[#EFE4CC] hover:border-[#E2B544]"
                          }`}
                      >
                        <span>{status}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10.5px] ${active ? "bg-[#E2B544] text-[#041535]" : "bg-[#FAF5EB] text-[#0B2A5B]"
                            }`}
                        >
                          {adminStatusCounts[status]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Admin Summary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-white rounded-2xl border border-[#EFE4CC] p-4 sm:p-5">
                <div className="text-[12px] font-medium text-[#5B6474] truncate">
                  {periodLabel} · Working Days
                </div>
                <div className="text-[26px] font-extrabold text-[#0B2A5B] mt-1">
                  {adminMetrics.workingDays}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#EFE4CC] p-4 sm:p-5">
                <div className="text-[12px] font-medium text-[#5B6474]">Average Attendance</div>
                <div className="text-[26px] font-extrabold text-[#15803D] mt-1">
                  {adminMetrics.avgPct}%
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#EFE4CC] p-4 sm:p-5">
                <div className="text-[12px] font-medium text-[#5B6474]">Late Check-ins</div>
                <div className="text-[26px] font-extrabold text-[#8A6510] mt-1">
                  {adminMetrics.lateCount}
                </div>
              </div>

              <div
                style={{
                  background: "linear-gradient(155deg, #071E47 0%, #0B2A5B 100%)",
                  borderRadius: "16px",
                  color: "#FFFFFF",
                }}
                className="p-4 sm:p-5 flex flex-col justify-between col-span-2 lg:col-span-1 shadow-md"
              >
                <div className="text-[12px] text-white/80 font-medium">
                  Attendance Summary Report
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
                  <button
                    type="button"
                    onClick={() => exportAttendanceCsv(adminVisibleLogs)}
                    className="tap inline-flex items-center gap-1.5 text-[14px] font-bold text-[#F4CF6A] hover:underline cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Export CSV</span>
                  </button>
                  <Link
                    href="/reports"
                    className="tap inline-flex items-center gap-1 text-[12.5px] font-semibold text-white/85 hover:text-[#F4CF6A]"
                  >
                    <span>Reports</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>

            {/* Admin Staff Roster List — Quick On-Screen View & Click-for-History */}
            <section className="bg-white rounded-2xl border border-[#EFE4CC] overflow-hidden shadow-2xs">
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#F1ECE1] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#C9971C]" />
                  <div>
                    <h2 style={{ color: "#0B2A5B", fontSize: "16px", fontWeight: 700 }}>
                      Staff Attendance List
                    </h2>
                    <p className="text-[11.5px] text-[#5B6474]">
                      Click any staff member to view their day-by-day Punch In, Punch Out &amp; total hours worked.
                    </p>
                  </div>
                </div>
                <span className="text-[12px] font-semibold text-[#5B6474]">
                  {adminStaffDirectory.length} staff member(s)
                </span>
              </div>

              {livePingBanner && (
                <div className="mx-4 sm:mx-5 mt-3">
                  <LivePingBanner
                    banner={livePingBanner}
                    onSignOut={(sid, key, name) => void handleSignOutFromPingBanner(sid, key, name)}
                    onDismiss={() => setLivePingBanner(null)}
                  />
                </div>
              )}

              {adminStaffDirectory.length === 0 ? (
                <div className="p-8 text-center text-[13.5px] text-[#5B6474]">
                  No staff members match the active search or status filter.
                </div>
              ) : (
                <div className="divide-y divide-[#F1ECE1]">
                  {adminStaffDirectory.map((item) => {
                    const isLivePunch =
                      (item.currentStatus === "Present" || item.currentStatus === "Late") &&
                      item.checkOutTime === "—";
                    return (
                      <div
                        key={item.person.key}
                        className="w-full px-4 sm:px-5 py-3.5 hover:bg-[#FAF7F2]/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedHistoryPerson(item.person)}
                          className="min-w-0 flex-1 text-left space-y-1 cursor-pointer"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#0B2A5B] text-[14.5px]">
                              {item.person.name}
                            </span>
                            <StatusBadge status={item.currentStatus} />
                            {item.punchCount > 1 && (
                              <span className="px-1.5 py-0.5 rounded bg-[#FAF5EB] border border-[#EFE4CC] text-[10.5px] font-semibold text-[#0B2A5B]">
                                {item.punchCount} punches
                              </span>
                            )}
                          </div>
                          <div className="text-[12px] text-[#5B6474] flex flex-wrap items-center gap-x-3 gap-y-0.5">
                            <span>{item.person.roleTitle}</span>
                            <span className="notranslate">
                              In: <strong className="text-[#14213D]">{item.checkInTime}</strong> · Out:{" "}
                              <strong className="text-[#14213D]">{item.checkOutTime}</strong>
                            </span>
                            <span className="notranslate inline-flex items-center gap-1 font-semibold text-[#0B2A5B]">
                              <Clock className="w-3 h-3 text-[#C9971C]" />
                              <span>{item.workedHoursLabel}</span>
                            </span>
                          </div>
                        </button>

                        <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                          <div className="text-left sm:text-right mr-1">
                            <div className="text-[11px] text-[#5B6474]">{periodLabel}</div>
                            <div className="notranslate text-[12.5px] font-bold text-[#0B2A5B]">
                              {item.presentDays}/{item.totalDays} days
                              {item.onLeaveDays > 0 ? ` · ${item.onLeaveDays} leave` : ""} · {item.periodHoursLabel}
                            </div>
                          </div>
                          {isLivePunch && (
                            <button
                              type="button"
                              disabled={pingBusyKey === item.person.key}
                              onClick={() => void handlePingStaffLocation(item.person)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#EFE4CC] hover:border-[#E2B544] text-[11.5px] font-bold text-[#0B2A5B] cursor-pointer disabled:opacity-55"
                            >
                              <Crosshair className="w-3.5 h-3.5 text-[#C9971C]" />
                              <span>
                                {pingBusyKey === item.person.key ? "Pinging..." : "Ping Location"}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedHistoryPerson(item.person)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FAF5EB] border border-[#EFE4CC] text-[11.5px] font-bold text-[#0B2A5B] cursor-pointer"
                          >
                            <span>History</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Admin Pending / Recent Leave Applications */}
            {staffLeaveRequests.length > 0 && (
              <section className="bg-white rounded-2xl border border-[#EFE4CC] p-4 sm:p-5 space-y-3 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#C9971C]" />
                    <h2 style={{ color: "#0B2A5B", fontSize: "16px", fontWeight: 700 }}>
                      Leave Applications
                    </h2>
                    {staffLeaveRequests.filter((l) => l.status === "Pending").length > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                        {staffLeaveRequests.filter((l) => l.status === "Pending").length} Pending
                      </span>
                    )}
                  </div>
                  <Link
                    href="/approvals"
                    className="text-[12px] font-bold text-[#0B2A5B] hover:text-[#C9971C] inline-flex items-center gap-1"
                  >
                    <span>Open Approvals</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="divide-y divide-[#F1ECE1]">
                  {staffLeaveRequests.slice(0, 8).map((lr) => {
                    const dateText =
                      lr.endDateISO && lr.endDateISO !== lr.leaveDateISO
                        ? `${formatShortDate(lr.leaveDateISO)} – ${formatShortDate(lr.endDateISO)}`
                        : formatShortDate(lr.leaveDateISO);
                    return (
                      <div
                        key={lr.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#0B2A5B] text-[14px]">{lr.name}</span>
                            <span className="text-[11.5px] text-[#5B6474]">{lr.roleTitle}</span>
                            <StatusBadge status={lr.status} />
                          </div>
                          <div className="text-[12.5px] font-semibold text-[#14213D]">
                            Leave Date: <span className="notranslate">{dateText}</span>
                          </div>
                          {lr.reason && (
                            <p className="text-[12px] text-[#5B6474]">Note: {lr.reason}</p>
                          )}
                        </div>
                        {lr.status === "Pending" && lr.approvalId && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={leaveDecisionBusyId === lr.id}
                              onClick={async () => {
                                setLeaveDecisionBusyId(lr.id);
                                await decideApproval(lr.approvalId as string, "Approved");
                                setLeaveDecisionBusyId(null);
                              }}
                              className="px-3 py-1.5 rounded-xl bg-[#15803D] text-white text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-55"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={leaveDecisionBusyId === lr.id}
                              onClick={async () => {
                                setLeaveDecisionBusyId(lr.id);
                                await decideApproval(lr.approvalId as string, "Rejected");
                                setLeaveDecisionBusyId(null);
                              }}
                              className="px-3 py-1.5 rounded-xl bg-white border border-red-200 text-[#C62828] text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-55"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Mobile Date-Wise Cards */}
            <div className="md:hidden space-y-4">
              {adminDateGroups.length === 0 ? (
                <div className="bg-white rounded-2xl border border-[#EFE4CC] p-8 text-center text-[13.5px] text-[#5B6474]">
                  No attendance entries match this calendar filter.
                </div>
              ) : (
                adminDateGroups.map((group) => (
                  <div key={group.dateISO} className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <span className="notranslate text-[13px] font-extrabold text-[#0B2A5B]">
                        {formatAttendanceDayTitle(group.dateISO, todayISO)}
                      </span>
                      <div className="flex items-center gap-1.5 text-[11px] font-bold">
                        {group.presentCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D]">
                            {group.presentCount} Present
                          </span>
                        )}
                        {group.lateCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E]">
                            {group.lateCount} Late
                          </span>
                        )}
                        {group.onLeaveCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-[#E0F2FE] text-[#0369A1]">
                            {group.onLeaveCount} On Leave
                          </span>
                        )}
                        {group.absentCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#C62828]">
                            {group.absentCount} Absent
                          </span>
                        )}
                      </div>
                    </div>

                    {group.entries.map((entry) => (
                      <div
                        key={entry.id}
                        className="bg-white rounded-2xl border border-[#EFE4CC] p-4 space-y-2.5 shadow-2xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedHistoryPerson({
                                  key: entry.name.trim().toLowerCase(),
                                  staffId: entry.staffId,
                                  userId: entry.userId,
                                  name: entry.name,
                                  roleTitle: entry.roleTitle,
                                })
                              }
                              className="font-bold text-[#0B2A5B] text-[15px] hover:underline cursor-pointer text-left"
                            >
                              {entry.name}
                            </button>
                            <div className="text-[12px] text-[#5B6474] flex flex-wrap items-center gap-1.5">
                              <span>{entry.roleTitle}</span>
                              {entry.punchCount > 1 && (
                                <button
                                  type="button"
                                  onClick={() => togglePunchDetails(entry.id)}
                                  className="px-1.5 py-0.5 rounded bg-[#FAF5EB] border border-[#EFE4CC] text-[10.5px] font-semibold text-[#0B2A5B] hover:border-[#E2B544] cursor-pointer"
                                >
                                  {entry.punchCount} punches {expandedPunchIds[entry.id] ? "▲" : "▼"}
                                </button>
                              )}
                            </div>
                          </div>
                          <StatusBadge status={entry.status} />
                        </div>
                        {entry.status === "Absent" ? (
                          <div className="pt-2 border-t border-[#F1ECE1] text-[12px] text-[#5B6474]">
                            No sign-in attendance recorded for this date.
                          </div>
                        ) : entry.status === "On Leave" ? (
                          <div className="pt-2 border-t border-[#F1ECE1] text-[12px] text-[#0369A1] font-medium">
                            Approved Leave{entry.overrideReason ? ` · ${entry.overrideReason}` : ""}
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#F1ECE1] text-[12px]">
                            <div>
                              <div className="text-[#5B6474]">Check-in</div>
                              <div className="notranslate font-bold text-[#0B2A5B]">
                                {entry.checkInTime}
                              </div>
                            </div>
                            <div>
                              <div className="text-[#5B6474]">Check-out</div>
                              <div className="notranslate font-semibold text-[#5B6474]">
                                {entry.checkOutTime}
                              </div>
                            </div>
                            <div>
                              <div className="text-[#5B6474]">Total Hours</div>
                              <div className="notranslate font-bold text-[#0B2A5B]">
                                {entry.workedHoursLabel}
                              </div>
                            </div>
                            <div>
                              <div className="text-[#5B6474]">Geo &amp; GPS</div>
                              <div
                                className={`font-semibold ${entry.geoVerified ? "text-[#15803D]" : "text-[#5B6474]"
                                  }`}
                              >
                                {entry.geoVerified ? "Verified" : "Off-site"}
                                {entry.distanceMeters !== null && entry.distanceMeters !== undefined
                                  ? ` (${formatDistanceMeters(entry.distanceMeters)})`
                                  : ""}
                              </div>
                              {entry.latitude !== null &&
                                entry.latitude !== undefined &&
                                entry.longitude !== null &&
                                entry.longitude !== undefined && (
                                  <a
                                    href={`https://maps.google.com/?q=${entry.latitude},${entry.longitude}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="notranslate block font-mono text-[10.5px] text-[#2563EB] hover:underline truncate"
                                  >
                                    {Number(entry.latitude).toFixed(5)}, {Number(entry.longitude).toFixed(5)}
                                  </a>
                                )}
                            </div>
                          </div>
                        )}
                        {entry.punchCount > 1 && expandedPunchIds[entry.id] && (
                          <div className="pt-2 border-t border-[#F1ECE1] text-[11.5px] text-[#5B6474] flex flex-wrap gap-x-3 gap-y-1">
                            {entry.punches.map((p, idx) => (
                              <span key={p.id} className="notranslate inline-flex flex-wrap items-center gap-1">
                                <strong className="text-[#0B2A5B]">#{idx + 1}:</strong> {p.checkInTime} – {p.checkOutTime}
                                <CheckOutReasonBadge punch={p} />
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ))
              )}
            </div>

            {/* Desktop Date-Wise Grouped Table */}
            <div className="hidden md:block bg-white rounded-2xl border border-[#EFE4CC] overflow-hidden shadow-2xs">
              <div className="px-5 py-3.5 border-b border-[#F1ECE1] flex items-center justify-between gap-2">
                <h2 style={{ color: "#0B2A5B", fontSize: "16px", fontWeight: 700 }}>
                  Date-Wise Attendance · {periodLabel}
                </h2>
                <span className="text-[12px] font-semibold text-[#5B6474]">
                  {adminDateGroups.length} day(s) · {adminVisibleLogs.length} record(s)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[640px] text-[13.5px]">
                  <thead>
                    <tr className="border-b border-[#F1ECE1] bg-[#FAF7F2]/70 text-[12px] text-[#5B6474]">
                      <th className="py-3 px-5 font-semibold">Staff</th>
                      <th className="py-3 px-4 font-semibold">Check-in</th>
                      <th className="py-3 px-4 font-semibold">Check-out</th>
                      <th className="py-3 px-4 font-semibold">Hours</th>
                      <th className="py-3 px-4 font-semibold">Geo &amp; GPS</th>
                      <th className="py-3 px-5 text-right font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1ECE1]">
                    {adminDateGroups.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#5B6474]">
                          No attendance entries match this calendar filter.
                        </td>
                      </tr>
                    ) : (
                      adminDateGroups.map((group) => (
                        <React.Fragment key={group.dateISO}>
                          <tr className="bg-[#FAF5EB]/80 border-y border-[#EFE4CC]">
                            <td colSpan={6} className="py-2 px-5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="notranslate text-[12.5px] font-extrabold text-[#0B2A5B]">
                                  {formatAttendanceDayTitle(group.dateISO, todayISO)}
                                </span>
                                <div className="flex items-center gap-2 text-[11px] font-bold">
                                  <span className="text-[#15803D]">{group.presentCount} Present</span>
                                  {group.lateCount > 0 && (
                                    <span className="text-[#92400E]">· {group.lateCount} Late</span>
                                  )}
                                  {group.onLeaveCount > 0 && (
                                    <span className="text-[#0369A1]">· {group.onLeaveCount} On Leave</span>
                                  )}
                                  <span className="text-[#C62828]">· {group.absentCount} Absent</span>
                                </div>
                              </div>
                            </td>
                          </tr>
                          {group.entries.map((entry) => (
                            <tr key={entry.id} className="hover:bg-[#FAF7F2]/70 transition-colors">
                              <td className="py-3 px-5">
                                <div className="font-bold text-[#0B2A5B] flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSelectedHistoryPerson({
                                        key: entry.name.trim().toLowerCase(),
                                        staffId: entry.staffId,
                                        userId: entry.userId,
                                        name: entry.name,
                                        roleTitle: entry.roleTitle,
                                      })
                                    }
                                    className="hover:underline cursor-pointer text-left"
                                  >
                                    {entry.name}
                                  </button>
                                  {entry.punchCount > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => togglePunchDetails(entry.id)}
                                      className="px-1.5 py-0.5 rounded bg-[#FAF5EB] border border-[#EFE4CC] text-[10.5px] font-semibold text-[#0B2A5B] hover:border-[#E2B544] cursor-pointer"
                                    >
                                      {entry.punchCount} punches {expandedPunchIds[entry.id] ? "▲" : "▼"}
                                    </button>
                                  )}
                                </div>
                                <div className="text-[12px] text-[#5B6474]">{entry.roleTitle}</div>
                                {entry.punchCount > 1 && expandedPunchIds[entry.id] && (
                                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[#5B6474]">
                                    {entry.punches.map((p, idx) => (
                                      <span key={p.id} className="notranslate inline-flex flex-wrap items-center gap-1">
                                        <strong className="text-[#0B2A5B]">#{idx + 1}:</strong> {p.checkInTime} – {p.checkOutTime}
                                        <CheckOutReasonBadge punch={p} />
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </td>
                              <td className="notranslate py-3 px-4 text-[#14213D] font-medium">
                                {entry.checkInTime}
                              </td>
                              <td className="notranslate py-3 px-4 text-[#5B6474]">
                                <div className="inline-flex flex-wrap items-center gap-1.5">
                                  <span>{entry.checkOutTime}</span>
                                  {entry.punchCount <= 1 && entry.status !== "Absent" && entry.status !== "On Leave" && (
                                    <CheckOutReasonBadge punch={entry} />
                                  )}
                                </div>
                              </td>
                              <td className="notranslate py-3 px-4 font-bold text-[#0B2A5B]">
                                {entry.workedHoursLabel}
                              </td>
                              <td className="py-3 px-4 font-semibold">
                                {entry.status === "Absent" ? (
                                  <span className="text-[12px] font-normal text-[#5B6474]">
                                    No sign-in recorded
                                  </span>
                                ) : entry.status === "On Leave" ? (
                                  <span className="text-[12px] font-medium text-[#0369A1]">
                                    Approved Leave{entry.overrideReason ? ` · ${entry.overrideReason}` : ""}
                                  </span>
                                ) : (
                                  <>
                                    <div className={entry.geoVerified ? "text-[#15803D]" : "text-[#5B6474]"}>
                                      {entry.geoVerified ? "Verified" : "Off-site"}
                                      {entry.distanceMeters !== null && entry.distanceMeters !== undefined
                                        ? ` (${formatDistanceMeters(entry.distanceMeters)})`
                                        : ""}
                                    </div>
                                    {entry.latitude !== null &&
                                      entry.latitude !== undefined &&
                                      entry.longitude !== null &&
                                      entry.longitude !== undefined && (
                                        <a
                                          href={`https://maps.google.com/?q=${entry.latitude},${entry.longitude}`}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="notranslate inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#2563EB] hover:underline mt-0.5"
                                        >
                                          <span>
                                            {Number(entry.latitude).toFixed(5)}, {Number(entry.longitude).toFixed(5)}
                                          </span>
                                          <ExternalLink className="w-3 h-3 shrink-0" />
                                        </a>
                                      )}
                                  </>
                                )}
                              </td>
                              <td className="py-3 px-5 text-right">
                                <StatusBadge status={entry.status} />
                              </td>
                            </tr>
                          ))}
                        </React.Fragment>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          /* MANAGER VIEW: My Attendance + Staff Today */
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div className="lg:col-span-5">{myAttendanceCard}</div>

              <section className="lg:col-span-7 bg-white rounded-2xl border border-[#EFE4CC] p-5 space-y-4 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 style={{ color: "#0B2A5B", fontSize: "16.5px", fontWeight: 700 }}>
                    Staff Today
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-[12px] font-bold">
                    <span className="px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#15803D]">
                      {todayCounts.present} Present
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-[#FEF3C7] text-[#92400E]">
                      {todayCounts.late} Late
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-[#FEE2E2] text-[#C62828]">
                      {todayCounts.absent} Absent
                    </span>
                  </div>
                </div>

                {/* Mobile Cards for Manager */}
                <div className="md:hidden space-y-2.5">
                  {managerTodayLogs.length === 0 ? (
                    <div className="rounded-xl border border-[#F1ECE1] bg-[#FAF7F2]/60 p-4 text-center text-[12.5px] text-[#5B6474]">
                      No staff sign-ins recorded today yet.
                    </div>
                  ) : (
                    managerTodayLogs.map((s) => (
                      <div
                        key={s.id}
                        className="rounded-xl border border-[#F1ECE1] bg-[#FAF7F2]/60 p-3 space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-[#0B2A5B] text-[14px]">{s.name}</div>
                            <div className="text-[11.5px] text-[#5B6474] flex flex-wrap items-center gap-1.5">
                              <span>{s.roleTitle}</span>
                              {s.punchCount > 1 && (
                                <button
                                  type="button"
                                  onClick={() => togglePunchDetails(`mgr-${s.id}`)}
                                  className="px-1.5 py-0.5 rounded bg-white border border-[#EFE4CC] text-[10px] font-semibold text-[#0B2A5B] cursor-pointer"
                                >
                                  {s.punchCount} punches {expandedPunchIds[`mgr-${s.id}`] ? "▲" : "▼"}
                                </button>
                              )}
                            </div>
                          </div>
                          <StatusBadge status={s.status} />
                        </div>
                        <div className="flex items-center justify-between text-[12px] text-[#5B6474] pt-1">
                          <span className="notranslate">
                            In: <strong className="text-[#0B2A5B]">{s.checkInTime}</strong> · Out:{" "}
                            {s.checkOutTime}
                          </span>
                          <span className={s.geoVerified ? "font-semibold text-[#15803D]" : ""}>
                            {s.geoVerified ? "Geo Verified" : "—"}
                          </span>
                        </div>
                        {s.punchCount > 1 && expandedPunchIds[`mgr-${s.id}`] && (
                          <div className="pt-1.5 border-t border-[#EAE2D3] text-[11px] text-[#5B6474] flex flex-wrap gap-x-3 gap-y-0.5">
                            {s.punches.map((p, idx) => (
                              <span key={p.id} className="notranslate inline-flex flex-wrap items-center gap-1">
                                <strong className="text-[#0B2A5B]">#{idx + 1}:</strong> {p.checkInTime} – {p.checkOutTime}
                                <CheckOutReasonBadge punch={p} />
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {/* Desktop Table for Manager */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[500px] text-[13.5px]">
                    <thead>
                      <tr className="border-b border-[#F1ECE1] text-[12px] text-[#5B6474]">
                        <th className="py-2.5 pr-3 font-semibold">Staff</th>
                        <th className="py-2.5 px-3 font-semibold">Check-in</th>
                        <th className="py-2.5 px-3 font-semibold">Check-out</th>
                        <th className="py-2.5 px-3 font-semibold">Geo</th>
                        <th className="py-2.5 pl-3 text-right font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1ECE1]">
                      {managerTodayLogs.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-[13px] text-[#5B6474]">
                            No staff sign-ins recorded today yet.
                          </td>
                        </tr>
                      ) : (
                        managerTodayLogs.map((s) => (
                          <tr key={s.id}>
                            <td className="py-3 pr-3">
                              <div className="font-bold text-[#0B2A5B]">
                                {s.name}
                                {s.punchCount > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => togglePunchDetails(`mgr-${s.id}`)}
                                    className="ml-2 px-1.5 py-0.5 rounded bg-[#FAF5EB] border border-[#EFE4CC] text-[10.5px] font-semibold text-[#0B2A5B] hover:border-[#E2B544] cursor-pointer"
                                  >
                                    {s.punchCount} punches {expandedPunchIds[`mgr-${s.id}`] ? "▲" : "▼"}
                                  </button>
                                )}
                              </div>
                              <div className="text-[12px] text-[#5B6474]">{s.roleTitle}</div>
                              {s.punchCount > 1 && expandedPunchIds[`mgr-${s.id}`] && (
                                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[#5B6474]">
                                  {s.punches.map((p, idx) => (
                                    <span key={p.id} className="notranslate inline-flex flex-wrap items-center gap-1">
                                      <strong className="text-[#0B2A5B]">#{idx + 1}:</strong> {p.checkInTime} – {p.checkOutTime}
                                      <CheckOutReasonBadge punch={p} />
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="notranslate py-3 px-3 text-[#14213D] font-medium">
                              {s.checkInTime}
                            </td>
                            <td className="notranslate py-3 px-3 text-[#5B6474]">{s.checkOutTime}</td>
                            <td className="py-3 px-3 font-semibold">
                              {s.geoVerified ? (
                                <span className="text-[#15803D]">Verified</span>
                              ) : (
                                <span className="text-[#5B6474]">—</span>
                              )}
                            </td>
                            <td className="py-3 pl-3 text-right">
                              <StatusBadge status={s.status} />
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>

            {/* Monthly Summary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-white rounded-2xl border border-[#EFE4CC] p-4 sm:p-5">
                <div className="text-[12px] font-medium text-[#5B6474]">
                  {managerMonthMetrics.monthLabel} · Working Days
                </div>
                <div className="text-[26px] font-extrabold text-[#0B2A5B] mt-1">
                  {managerMonthMetrics.workingDays}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#EFE4CC] p-4 sm:p-5">
                <div className="text-[12px] font-medium text-[#5B6474]">Average Attendance</div>
                <div className="text-[26px] font-extrabold text-[#15803D] mt-1">
                  {managerMonthMetrics.avgPct}%
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#EFE4CC] p-4 sm:p-5">
                <div className="text-[12px] font-medium text-[#5B6474]">Late Check-ins</div>
                <div className="text-[26px] font-extrabold text-[#8A6510] mt-1">
                  {managerMonthMetrics.lateCount}
                </div>
              </div>

              <a
                href="#my-attendance-history"
                style={{
                  background: "linear-gradient(155deg, #071E47 0%, #0B2A5B 100%)",
                  borderRadius: "16px",
                  color: "#FFFFFF",
                }}
                className="interactive-card p-4 sm:p-5 flex flex-col justify-between col-span-2 lg:col-span-1 shadow-md"
              >
                <div className="text-[12px] text-white/80 font-medium">
                  Personal Attendance Log
                </div>
                <div className="text-[16px] font-bold text-[#F4CF6A] inline-flex items-center gap-1.5 mt-2">
                  <span>View My History</span>
                  <ArrowRight className="w-4 h-4" />
                </div>
              </a>
            </div>

            {/* LEAVE APPLICATION SECTION (Subject to Admin Approval) */}
            <section
              id="leave-application"
              className="bg-white rounded-2xl border border-[#EFE4CC] p-5 space-y-4 shadow-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#C9971C]" />
                  <div>
                    <h2 style={{ color: "#0B2A5B", fontSize: "16.5px", fontWeight: 700 }}>
                      Leave Application
                    </h2>
                    <p className="text-[12px] text-[#5B6474]">
                      Select your leave date and add an optional note. Requests require Admin approval and reflect automatically in your attendance report once approved.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <form onSubmit={handleSubmitLeaveApplication} className="lg:col-span-5 space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="leave-date-input"
                        className="text-[12px] font-bold text-[#0B2A5B]"
                      >
                        Leave Date *
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setShowMultiDayLeave((v) => !v);
                          if (!leaveEndDate || leaveEndDate < leaveDate) {
                            setLeaveEndDate(leaveDate);
                          }
                        }}
                        className="text-[11.5px] font-bold text-[#C9971C] hover:underline cursor-pointer"
                      >
                        {showMultiDayLeave ? "Single day only" : "+ Multiple days"}
                      </button>
                    </div>
                    <input
                      id="leave-date-input"
                      type="date"
                      required
                      value={leaveDate}
                      onChange={(e) => {
                        const next = e.target.value;
                        setLeaveDate(next);
                        if (!showMultiDayLeave || leaveEndDate < next) {
                          setLeaveEndDate(next);
                        }
                      }}
                      className="w-full h-10 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] px-3 text-[13px] font-semibold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                    />
                  </div>

                  {showMultiDayLeave && (
                    <div>
                      <label
                        htmlFor="leave-end-date-input"
                        className="block text-[12px] font-bold text-[#0B2A5B] mb-1"
                      >
                        To Date *
                      </label>
                      <input
                        id="leave-end-date-input"
                        type="date"
                        required
                        min={leaveDate}
                        value={leaveEndDate}
                        onChange={(e) => setLeaveEndDate(e.target.value)}
                        className="w-full h-10 rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] px-3 text-[13px] font-semibold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="leave-reason-input"
                      className="block text-[12px] font-bold text-[#0B2A5B] mb-1"
                    >
                      Note / Reason (Optional)
                    </label>
                    <textarea
                      id="leave-reason-input"
                      rows={2}
                      value={leaveReason}
                      onChange={(e) => setLeaveReason(e.target.value)}
                      placeholder="Write a brief note or reason for leave (optional)..."
                      className="w-full rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] px-3 py-2 text-[13px] text-[#14213D] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
                    />
                  </div>

                  {leaveFeedback && (
                    <div
                      className={`rounded-xl border px-3 py-2 text-[12px] font-semibold ${leaveFeedback.ok
                          ? "bg-[#ECFDF5] border-[#BBF7D0] text-[#15803D]"
                          : "bg-red-50 border-red-200 text-[#C62828]"
                        }`}
                    >
                      {leaveFeedback.text}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={leaveSubmitting || !leaveDate}
                    className="w-full h-10 rounded-xl bg-[#0B2A5B] hover:bg-[#071D44] text-white text-[13px] font-bold cursor-pointer disabled:opacity-60"
                  >
                    {leaveSubmitting ? "Submitting..." : "Submit Leave Application"}
                  </button>
                </form>

                <div className="lg:col-span-7 space-y-2.5">
                  <div className="text-[12.5px] font-bold text-[#0B2A5B]">
                    My Leave Requests ({myLeaveRequests.length})
                  </div>
                  {myLeaveRequests.length === 0 ? (
                    <div className="rounded-xl border border-[#F1ECE1] bg-[#FAF7F2]/60 p-6 text-center text-[12.5px] text-[#5B6474]">
                      No leave applications submitted yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#F1ECE1] rounded-xl border border-[#F1ECE1] bg-[#FAF7F2]/40">
                      {myLeaveRequests.slice(0, 8).map((lr) => {
                        const dateText =
                          lr.endDateISO && lr.endDateISO !== lr.leaveDateISO
                            ? `${formatShortDate(lr.leaveDateISO)} – ${formatShortDate(lr.endDateISO)}`
                            : formatShortDate(lr.leaveDateISO);
                        return (
                          <div key={lr.id} className="p-3 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="notranslate font-bold text-[#0B2A5B] text-[13px]">
                                {dateText}
                              </span>
                              <StatusBadge status={lr.status} />
                            </div>
                            {lr.reason && (
                              <div className="text-[12px] text-[#5B6474]">{lr.reason}</div>
                            )}
                            {lr.adminNote && (
                              <div className="text-[11.5px] font-medium text-[#0B2A5B]">
                                Admin note: {lr.adminNote}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* MANAGER'S OWN DETAILED ATTENDANCE HISTORY (Strictly Own Records) */}
            <section
              id="my-attendance-history"
              className="bg-white rounded-2xl border border-[#EFE4CC] p-4 sm:p-5 space-y-4 shadow-2xs"
            >
              <AttendanceHistorySection
                person={myRosterPerson}
                allLogs={allAttendanceLogs}
                logsByDate={logsByDate}
                todayISO={todayISO}
                initialPreset="month"
                initialFromDate={`${currentMonth}-01`}
                initialToDate={todayISO}
                title="My Attendance History"
                subtitle={`${myRosterPerson.name} · View your Punch In, Punch Out, total hours worked & status by date range.`}
              />
            </section>
          </>
        )}
      </div>

      {/* Admin Staff Detailed Attendance History Modal */}
      {isAdmin &&
        selectedHistoryPerson &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-attendance-history-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-5"
          >
            <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white border border-[#EFE4CC] shadow-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#EFE4CC] bg-[#FAF7F2] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#0B2A5B] text-[#F4CF6A] flex items-center justify-center shrink-0">
                    <History className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="user-attendance-history-title"
                      className="text-[16.5px] font-bold text-[#0B2A5B] truncate"
                    >
                      {selectedHistoryPerson.name} — Attendance History
                    </h2>
                    <p className="text-[12px] text-[#5B6474] truncate">
                      {selectedHistoryPerson.roleTitle} · Day-by-day Punch In, Punch Out &amp; hours worked
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={pingBusyKey === selectedHistoryPerson.key}
                    onClick={() => void handlePingStaffLocation(selectedHistoryPerson)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-[#EFE4CC] hover:border-[#E2B544] text-[12px] font-bold text-[#0B2A5B] cursor-pointer disabled:opacity-55"
                  >
                    <Crosshair className="w-3.5 h-3.5 text-[#C9971C]" />
                    <span>
                      {pingBusyKey === selectedHistoryPerson.key ? "Pinging..." : "Ping Location"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedHistoryPerson(null)}
                    aria-label="Close attendance history"
                    className="p-2 rounded-xl text-[#5B6474] hover:bg-white border border-transparent hover:border-[#EFE4CC] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {livePingBanner && livePingBanner.key === selectedHistoryPerson.key && (
                <div className="mx-4 sm:mx-5 mt-3">
                  <LivePingBanner
                    banner={livePingBanner}
                    onSignOut={(sid, key, name) => void handleSignOutFromPingBanner(sid, key, name)}
                    onDismiss={() => setLivePingBanner(null)}
                  />
                </div>
              )}

              <div className="p-4 sm:p-5 overflow-y-auto">
                <AttendanceHistorySection
                  key={`${selectedHistoryPerson.key}-${modalInitialRange.preset}-${modalInitialRange.from}-${modalInitialRange.to}`}
                  person={selectedHistoryPerson}
                  allLogs={allAttendanceLogs}
                  logsByDate={logsByDate}
                  todayISO={todayISO}
                  initialPreset={modalInitialRange.preset}
                  initialFromDate={modalInitialRange.from}
                  initialToDate={modalInitialRange.to}
                  title="Selected Date Range"
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </PageShell>
  );
}
