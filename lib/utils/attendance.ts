import { type StaffAttendanceLogEntry, type StaffAttendanceRecord, type SystemUser } from "@/lib/mock/dashboard";
import {
  getIstTimeLabel,
  getTodayISO,
  parseTimeLabelToMinutes,
  sortAttendancePunchesNewestFirst,
} from "@/lib/utils/bookings";

export interface DailyAttendanceEntry extends StaffAttendanceLogEntry {
  punchCount: number;
  punches: StaffAttendanceLogEntry[];
  workedMinutes: number | null;
  workedHoursLabel: string;
  isOngoing: boolean;
}

export interface CheckOutReasonMeta {
  label: string;
  className: string;
}

export function getCheckOutReasonMeta(
  punch: Pick<StaffAttendanceLogEntry, "checkOutTime" | "checkOutReason">
): CheckOutReasonMeta | null {
  if (!punch.checkOutTime || punch.checkOutTime === "—") return null;
  const reason = (punch.checkOutReason || "").trim().toLowerCase();
  if (reason === "geofence_timeout") {
    return {
      label: "Location Fence",
      className: "bg-amber-50 text-amber-800 border-amber-200",
    };
  }
  if (reason === "manual") {
    return {
      label: "Manual",
      className: "bg-[#FAF5EB] text-[#0B2A5B] border-[#EFE4CC]",
    };
  }
  if (reason === "logout") {
    return {
      label: "Logout",
      className: "bg-slate-100 text-[#5B6474] border-slate-200",
    };
  }
  if (reason === "admin_signout") {
    return {
      label: "Admin Sign-Out",
      className: "bg-purple-50 text-purple-800 border-purple-200",
    };
  }
  if (reason === "session_expired") {
    return {
      label: "Session Expired",
      className: "bg-slate-100 text-[#5B6474] border-slate-200",
    };
  }
  if (reason === "auto_closed" || punch.checkOutTime === "Auto-closed") {
    return {
      label: "Auto-closed",
      className: "bg-red-50 text-[#C62828] border-red-200",
    };
  }
  return null;
}

export interface RosterPerson {
  key: string;
  staffId: string;
  userId?: string;
  name: string;
  roleTitle: string;
}

export function formatWorkedDuration(
  totalMinutes: number | null,
  isOngoing = false
): string {
  if (totalMinutes === null) return "—";
  const mins = Math.max(0, Math.round(totalMinutes));
  let base: string;
  if (mins < 60) {
    base = `${mins}m`;
  } else {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    base = `${h}h ${String(m).padStart(2, "0")}m`;
  }
  return isOngoing ? `${base} (live)` : base;
}

export function calculatePunchMinutes(
  punch: Pick<StaffAttendanceLogEntry, "checkInTime" | "checkOutTime">,
  dISO: string,
  todayISO: string,
  nowMinutes: number | null
): { minutes: number | null; ongoing: boolean } {
  const inMin = parseTimeLabelToMinutes(punch.checkInTime);
  if (inMin === null) return { minutes: null, ongoing: false };

  if (punch.checkOutTime && punch.checkOutTime !== "—" && punch.checkOutTime !== "Auto-closed") {
    const outMin = parseTimeLabelToMinutes(punch.checkOutTime);
    if (outMin !== null) {
      return {
        minutes: outMin >= inMin ? outMin - inMin : 0,
        ongoing: false,
      };
    }
    return { minutes: null, ongoing: false };
  }

  if (punch.checkOutTime === "—" && dISO === todayISO && nowMinutes !== null) {
    return {
      minutes: nowMinutes >= inMin ? nowMinutes - inMin : 0,
      ongoing: true,
    };
  }

  return { minutes: null, ongoing: false };
}

export function calculateDayWorkedMinutes(
  punches: Array<Pick<StaffAttendanceLogEntry, "checkInTime" | "checkOutTime">>,
  dISO: string,
  todayISO: string = getTodayISO()
): { totalMinutes: number | null; isOngoing: boolean } {
  const nowMinutes = parseTimeLabelToMinutes(getIstTimeLabel());
  let sum = 0;
  let hasMeasured = false;
  let isOngoing = false;

  for (const p of punches) {
    const res = calculatePunchMinutes(p, dISO, todayISO, nowMinutes);
    if (res.minutes !== null) {
      sum += res.minutes;
      hasMeasured = true;
    }
    if (res.ongoing) {
      isOngoing = true;
    }
  }

  return {
    totalMinutes: hasMeasured ? sum : null,
    isOngoing,
  };
}

export function matchesRosterPerson(
  log: Pick<StaffAttendanceLogEntry, "name" | "userId" | "staffId">,
  person: Pick<RosterPerson, "key" | "staffId" | "userId" | "name">
): boolean {
  if (person.userId && log.userId && log.userId.toLowerCase() === person.userId.toLowerCase()) {
    return true;
  }
  if (
    log.staffId &&
    (log.staffId.toLowerCase() === person.staffId.toLowerCase() ||
      (person.userId &&
        (log.staffId.toLowerCase() === person.userId.toLowerCase() ||
          log.staffId.toLowerCase() === `st-${person.userId.toLowerCase()}`)))
  ) {
    return true;
  }
  return log.name.trim().toLowerCase() === person.name.trim().toLowerCase();
}

export function buildTrackedStaffRoster(
  users: SystemUser[],
  staffAttendance: StaffAttendanceRecord[],
  allAttendanceLogs: StaffAttendanceLogEntry[]
): RosterPerson[] {
  const map = new Map<string, RosterPerson>();
  const activeNonAdminUsers = users.filter(
    (u) => u.active && u.approvalStatus === "Approved" && u.role !== "Admin"
  );

  for (const u of activeNonAdminUsers) {
    const key = u.name.trim().toLowerCase();
    map.set(key, {
      key,
      staffId: u.id,
      userId: u.userId,
      name: u.name,
      roleTitle: u.role,
    });
  }

  if (map.size === 0) {
    for (const s of staffAttendance) {
      if (s.roleTitle.toLowerCase().includes("admin")) continue;
      const key = s.name.trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          key,
          staffId: s.id,
          name: s.name,
          roleTitle: s.roleTitle,
        });
      }
    }
    for (const l of allAttendanceLogs) {
      if (l.roleTitle.toLowerCase().includes("admin")) continue;
      const key = l.name.trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          key,
          staffId: l.staffId,
          userId: l.userId,
          name: l.name,
          roleTitle: l.roleTitle,
        });
      }
    }
  }

  return Array.from(map.values());
}

export function buildConsolidatedDayEntries(
  dayLogs: StaffAttendanceLogEntry[],
  dISO: string,
  todayISO: string,
  roster: RosterPerson[]
): DailyAttendanceEntry[] {
  const byPerson = new Map<string, StaffAttendanceLogEntry[]>();

  for (const l of dayLogs) {
    const pKey = (l.name || l.userId || l.staffId).trim().toLowerCase();
    const arr = byPerson.get(pKey) || [];
    arr.push(l);
    byPerson.set(pKey, arr);
  }

  const result: DailyAttendanceEntry[] = [];
  const coveredKeys = new Set<string>();

  for (const [pKey, rawPunches] of byPerson.entries()) {
    const leaveLog = rawPunches.find((p) => p.status === "On Leave");
    const workPunchesRaw = rawPunches.filter((p) => p.status !== "On Leave");
    const effectiveRaw = workPunchesRaw.length > 0 ? workPunchesRaw : rawPunches;
    const punchesNewestFirst = sortAttendancePunchesNewestFirst(effectiveRaw);
    const latest = punchesNewestFirst[0];
    const earliest = punchesNewestFirst[punchesNewestFirst.length - 1];

    coveredKeys.add(pKey);
    if (latest.userId) coveredKeys.add(latest.userId.toLowerCase());
    if (latest.staffId) coveredKeys.add(latest.staffId.toLowerCase());

    if (workPunchesRaw.length === 0 && leaveLog) {
      result.push({
        ...leaveLog,
        checkInTime: "—",
        checkOutTime: "—",
        geoVerified: false,
        distanceMeters: null,
        latitude: null,
        longitude: null,
        status: "On Leave",
        punchCount: 0,
        punches: [],
        workedMinutes: null,
        workedHoursLabel: "On Leave",
        isOngoing: false,
      });
      continue;
    }

    const chronologicalPunches = [...punchesNewestFirst].reverse();
    const { totalMinutes, isOngoing } = calculateDayWorkedMinutes(
      chronologicalPunches,
      dISO,
      todayISO
    );
    const gpsSource = punchesNewestFirst.find(
      (p) =>
        p.latitude !== null &&
        p.latitude !== undefined &&
        p.longitude !== null &&
        p.longitude !== undefined
    );

    result.push({
      ...latest,
      checkInTime: earliest.checkInTime,
      checkOutTime: latest.checkOutTime,
      geoVerified: punchesNewestFirst.some((p) => p.geoVerified),
      distanceMeters: gpsSource?.distanceMeters ?? latest.distanceMeters ?? null,
      latitude: gpsSource?.latitude ?? latest.latitude ?? null,
      longitude: gpsSource?.longitude ?? latest.longitude ?? null,
      status: punchesNewestFirst.some((p) => p.status === "Late") ? "Late" : latest.status,
      punchCount: punchesNewestFirst.length,
      punches: chronologicalPunches,
      workedMinutes: totalMinutes,
      workedHoursLabel: formatWorkedDuration(totalMinutes, isOngoing),
      isOngoing,
    });
  }

  if (dISO <= todayISO) {
    for (const staff of roster) {
      const matched =
        coveredKeys.has(staff.key) ||
        (staff.userId && coveredKeys.has(staff.userId.toLowerCase())) ||
        coveredKeys.has(staff.staffId.toLowerCase());
      if (!matched) {
        result.push({
          id: `auto-absent-${dISO}-${staff.key}`,
          staffId: staff.staffId,
          userId: staff.userId,
          dateISO: dISO,
          name: staff.name,
          roleTitle: staff.roleTitle,
          checkInTime: "—",
          checkOutTime: "—",
          geoVerified: false,
          distanceMeters: null,
          latitude: null,
          longitude: null,
          status: "Absent",
          punchCount: 0,
          punches: [],
          workedMinutes: null,
          workedHoursLabel: "—",
          isOngoing: false,
        });
      }
    }
  }

  return result;
}
