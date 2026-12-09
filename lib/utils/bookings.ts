import type {
  BookingDayScheduleItem,
  BookingRecord,
  BookingStatus,
  HallName,
  MaintenanceTicket,
} from "@/lib/mock/dashboard";

export const BASE_RENT_PER_FLOOR = 5000;
export const AC_SURCHARGE_PER_FLOOR = 2000;
export const DEFAULT_SECURITY_DEPOSIT = 15000;

export const HALL_OPTIONS: HallName[] = [
  "Ground Floor",
  "Ground + First Floor",
];

/** Returns number of floors included in the selected hall (1 for single floor, 2 for double floor). */
export function getFloorCount(hall: HallName): number {
  return hall === "Ground + First Floor" ? 2 : 1;
}

/**
 * Calculates standard hall rent:
 * ₹5,000 per floor (Single = ₹5,000, Double = ₹10,000) plus ₹2,000 per floor when A.C. is enabled,
 * multiplied by the number of booking days.
 */
export function calculateHallRent(
  hall: HallName,
  isAC: boolean,
  days = 1
): number {
  const floors = getFloorCount(hall);
  const perFloorRate = BASE_RENT_PER_FLOOR + (isAC ? AC_SURCHARGE_PER_FLOOR : 0);
  return floors * perFloorRate * Math.max(1, days);
}

export const EVENT_TYPES = [
  "Wedding",
  "Walima",
  "Nikah",
  "Engagement",
  "Birthday",
  "Akika",
  "Funeral",
  "Community Meeting",
  "Others",
] as const;

export const TIMING_PRESETS = [
  "10:00 AM – 10:00 PM",
  "9:00 AM – 4:00 PM",
  "5:00 PM – 11:00 PM",
  "4:00 PM – 8:00 PM",
] as const;

/** Returns today's date formatted as YYYY-MM-DD in IST (Asia/Kolkata). */
export function getTodayISO(): string {
  return new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Kolkata",
  });
}

/** Returns current time formatted as "hh:mm am/pm" in IST (Asia/Kolkata). */
export function getIstTimeLabel(date: Date = new Date()): string {
  return date.toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

/** Parses "06:19 pm" / "10:05 AM" into minutes since midnight for chronological sorting. */
export function parseTimeLabelToMinutes(label?: string | null): number | null {
  if (!label) return null;
  const m = label.trim().match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/i);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2]);
  const meridiem = m[3].toLowerCase();
  if (hour === 12) {
    hour = meridiem === "am" ? 0 : 12;
  } else if (meridiem === "pm") {
    hour += 12;
  }
  return hour * 60 + minute;
}

/** Sorts a day's attendance punches newest-first using createdAt, falling back to checkInTime. */
export function sortAttendancePunchesNewestFirst<
  T extends { createdAt?: string; checkInTime: string; id?: string }
>(punches: T[]): T[] {
  return [...punches].sort((a, b) => {
    const tA = a.createdAt ? Date.parse(a.createdAt) : NaN;
    const tB = b.createdAt ? Date.parse(b.createdAt) : NaN;
    if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) {
      return tB - tA;
    }
    const mA = parseTimeLabelToMinutes(a.checkInTime);
    const mB = parseTimeLabelToMinutes(b.checkInTime);
    if (mA !== null && mB !== null && mA !== mB) {
      return mB - mA;
    }
    return 0;
  });
}

export const REFERENCE_TODAY_ISO = getTodayISO();

/** Returns true if the provided YYYY-MM-DD is strictly before today's date. */
export function isDateInPast(iso: string): boolean {
  return Boolean(iso && iso < getTodayISO());
}

const MONTH_INDEX: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

/** Parses dates such as "15 Oct 2026", "28–29 Oct 2026", or "2026-10-15" into "YYYY-MM-DD". */
export function parseDisplayDateToISO(input: string): string {
  const trimmed = input.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(/(\d{1,2})(?:[–-]\d{1,2})?\s+([A-Za-z]{3})\s+(\d{4})/);
  if (!match) return "";
  const day = match[1].padStart(2, "0");
  const month = MONTH_INDEX[match[2].toLowerCase()];
  const year = match[3];
  return month ? `${year}-${month}-${day}` : "";
}

/**
 * Checks whether two venue selections physically overlap.
 * "Ground + First Floor" occupies Ground Floor as well.
 */
export function hallsConflict(hallA: string, hallB: string): boolean {
  const a = hallA.toLowerCase();
  const b = hallB.toLowerCase();
  if (a === b) return true;
  if (
    (a.includes("ground") && b.includes("ground")) ||
    (a.includes("first floor") && b.includes("first floor"))
  ) {
    return true;
  }
  return false;
}

/** Checks whether dateISO falls inclusively within [startISO, endISO || startISO]. */
export function isDateInRange(
  dateISO: string,
  startISO: string,
  endISO?: string
): boolean {
  const effectiveEnd = endISO && endISO >= startISO ? endISO : startISO;
  return dateISO >= startISO && dateISO <= effectiveEnd;
}

/** Returns true for active bookings that actually hold/lock the hall slot (excludes Cancelled & unapproved requests). */
export function isApprovedBookingSlot(booking: Pick<BookingRecord, "status">): boolean {
  return booking.status !== "Cancelled" && booking.status !== "Awaiting approval";
}

/** Enumerates every YYYY-MM-DD date from startISO through endISO (capped at 60 days). */
export function enumerateBookingDates(startISO: string, endISO?: string): string[] {
  if (!startISO) return [];
  const finalEnd = endISO && endISO >= startISO ? endISO : startISO;
  const start = new Date(`${startISO}T00:00:00Z`);
  const end = new Date(`${finalEnd}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [startISO];
  const dates: string[] = [];
  const cur = new Date(start.getTime());
  while (cur <= end && dates.length < 60) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return dates;
}

/** Resolves the specific hall reserved by a booking on a given date (supports per-day multi-day schedules). */
export function getBookingHallForDate(
  booking: Pick<BookingRecord, "hall" | "daySchedule">,
  dateISO: string
): HallName {
  const match = booking.daySchedule?.find((d) => d.dateISO === dateISO);
  return match?.hall ?? booking.hall;
}

/** Resolves whether A.C. is enabled for a booking on a given date. */
export function getBookingAcForDate(
  booking: Pick<BookingRecord, "isAC" | "daySchedule">,
  dateISO: string
): boolean {
  const match = booking.daySchedule?.find((d) => d.dateISO === dateISO);
  return match ? Boolean(match.isAC) : Boolean(booking.isAC);
}

/** Calculates summed hall rent and A.C. charges across a multi-day per-date schedule. */
export function calculateMultiDayScheduleTotals(
  schedule: BookingDayScheduleItem[],
  baseRentPerFloor = BASE_RENT_PER_FLOOR,
  acSurchargePerFloor = AC_SURCHARGE_PER_FLOOR
): {
  hallRent: number;
  acCharge: number;
  totalRent: number;
  days: Array<BookingDayScheduleItem & { floorRent: number; acRent: number; dayTotal: number }>;
} {
  let hallRent = 0;
  let acCharge = 0;
  const days = schedule.map((item) => {
    const floors = getFloorCount(item.hall);
    const floorRent = floors * baseRentPerFloor;
    const acRent = item.isAC ? floors * acSurchargePerFloor : 0;
    hallRent += floorRent;
    acCharge += acRent;
    return {
      ...item,
      floorRent,
      acRent,
      dayTotal: floorRent + acRent,
    };
  });
  return {
    hallRent,
    acCharge,
    totalRent: hallRent + acCharge,
    days,
  };
}

/** Finds an unapproved (Awaiting approval) booking on a date + hall, if any. */
export function getHallAwaitingApprovalBooking(
  dateISO: string,
  hall: string,
  bookings: BookingRecord[],
  excludeBookingId?: string
): BookingRecord | undefined {
  return bookings.find(
    (b) =>
      b.id !== excludeBookingId &&
      b.status === "Awaiting approval" &&
      isDateInRange(dateISO, b.dateISO, b.endDateISO) &&
      hallsConflict(getBookingHallForDate(b, dateISO), hall)
  );
}

/** Checks if a given single date + hall conflicts with any approved/scheduled booking or maintenance block. */
export function getHallDateConflict(
  dateISO: string,
  hall: string,
  bookings: BookingRecord[],
  tickets: MaintenanceTicket[],
  excludeBookingId?: string
): { available: boolean; reason?: string } {
  const bookingClash = bookings.find(
    (b) =>
      b.id !== excludeBookingId &&
      isApprovedBookingSlot(b) &&
      isDateInRange(dateISO, b.dateISO, b.endDateISO) &&
      hallsConflict(getBookingHallForDate(b, dateISO), hall)
  );
  if (bookingClash) {
    return {
      available: false,
      reason: `Booked (#${bookingClash.receiptNo} · ${bookingClash.eventTitle})`,
    };
  }

  const maintenanceClash = tickets.find(
    (t) =>
      t.blockHall &&
      (t.status === "Approved" || t.status === "In Progress") &&
      t.blockDateISO === dateISO &&
      hallsConflict(t.location, hall)
  );
  if (maintenanceClash) {
    return {
      available: false,
      reason: `Maintenance (${maintenanceClash.ticketNo})`,
    };
  }

  return { available: true };
}

/** Returns true when no hall matching hallFilter (default "All") is free on dateISO. */
export function isDateFullyBooked(
  dateISO: string,
  bookings: BookingRecord[],
  tickets: MaintenanceTicket[],
  hallFilter = "All",
  excludeBookingId?: string
): boolean {
  const targetHalls =
    hallFilter === "All"
      ? HALL_OPTIONS
      : HALL_OPTIONS.filter((h) => hallsConflict(h, hallFilter));
  return targetHalls.every(
    (h) => !getHallDateConflict(dateISO, h, bookings, tickets, excludeBookingId).available
  );
}

/** Checks whether two date ranges [startA, endA] and [startB, endB] overlap. */
export function dateRangesOverlap(
  startA: string,
  endA: string | undefined,
  startB: string,
  endB?: string
): boolean {
  const finalEndA = endA && endA >= startA ? endA : startA;
  const finalEndB = endB && endB >= startB ? endB : startB;
  return startA <= finalEndB && finalEndA >= startB;
}

/** Returns inclusive day count between startISO and endISO (minimum 1). */
export function countBookingDays(startISO: string, endISO?: string): number {
  if (!startISO) return 1;
  if (!endISO || endISO <= startISO) return 1;
  const start = new Date(`${startISO}T00:00:00`);
  const end = new Date(`${endISO}T00:00:00`);
  const diffDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays + 1);
}

/** Returns 1-based day index if dateISO is inside a multi-day booking, else null. */
export function getMultiDayIndex(
  dateISO: string,
  startISO: string,
  endISO?: string
): { dayIndex: number; totalDays: number } | null {
  const totalDays = countBookingDays(startISO, endISO);
  if (totalDays <= 1 || !isDateInRange(dateISO, startISO, endISO)) return null;
  const start = new Date(`${startISO}T00:00:00`);
  const cur = new Date(`${dateISO}T00:00:00`);
  const dayIndex = Math.round((cur.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return { dayIndex, totalDays };
}

export function formatShortDate(iso: string): string {
  if (!iso) return "";
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatWeekdayDate(iso: string): string {
  if (!iso) return "";
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
}

export function formatFullWeekdayDate(iso: string): string {
  if (!iso) return "";
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
}

export function getDayMonthParts(iso: string): { day: string; month: string } {
  if (!iso) return { day: "--", month: "---" };
  const date = new Date(`${iso}T00:00:00`);
  return {
    day: String(date.getDate()).padStart(2, "0"),
    month: date.toLocaleDateString("en-GB", { month: "short" }).toUpperCase(),
  };
}

export function getBookingElectricityCharge(booking: BookingRecord): number {
  if (booking.electricityWaived) return 0;
  const open = Number(booking.meterOpeningUnit);
  const close = Number(booking.meterClosingUnit);
  if (Number.isFinite(open) && Number.isFinite(close) && close >= open) {
    const rate = Number(booking.electricityRatePerUnit ?? 15);
    return Math.round((close - open) * rate);
  }
  return 0;
}

export function getBookingBalance(booking: BookingRecord): number {
  if (booking.isFreeUse || booking.status === "Cancelled") return 0;
  const elecCharge = getBookingElectricityCharge(booking);
  return Math.max(0, booking.rent + booking.deposit + elecCharge - booking.paid);
}

export function formatBookingCode(receiptNo: string): string {
  return `BK-2026-${receiptNo.padStart(4, "0")}`;
}

export const STATUS_VISUALS: Record<
  BookingStatus | "Maintenance",
  { dot: string; chipBg: string; chipText: string; bar: string }
> = {
  Confirmed: {
    dot: "#15803D",
    chipBg: "#DCFCE7",
    chipText: "#15803D",
    bar: "#15803D",
  },
  Pending: {
    dot: "#F5B700",
    chipBg: "#FEF3C7",
    chipText: "#92400E",
    bar: "#F5B700",
  },
  "Awaiting approval": {
    dot: "#1D4ED8",
    chipBg: "#DBEAFE",
    chipText: "#1D4ED8",
    bar: "#1D4ED8",
  },
  Completed: {
    dot: "#4B5563",
    chipBg: "#F1F5F9",
    chipText: "#4B5563",
    bar: "#4B5563",
  },
  Cancelled: {
    dot: "#C62828",
    chipBg: "#FEE2E2",
    chipText: "#C62828",
    bar: "#C62828",
  },
  Maintenance: {
    dot: "#6D28D9",
    chipBg: "#F3E8FF",
    chipText: "#6D28D9",
    bar: "#6D28D9",
  },
};

export function exportBookingsCsv(bookings: BookingRecord[]): void {
  const rows = [
    [
      "Booking ID",
      "Event",
      "Applicant",
      "Phone",
      "Hall",
      "Date",
      "Timing",
      "Guests",
      "Rent",
      "Deposit",
      "Paid",
      "Balance",
      "Status",
    ],
    ...bookings.map((b) => [
      formatBookingCode(b.receiptNo),
      b.eventTitle,
      b.applicantName,
      b.phone,
      b.hall,
      b.dateLabel,
      b.timing,
      String(b.guests),
      String(b.rent),
      String(b.deposit),
      String(b.paid),
      String(getBookingBalance(b)),
      b.status,
    ]),
  ];
  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "bookings-export.csv";
  link.click();
  URL.revokeObjectURL(url);
}

