"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Lock,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react";
import { useDashboard } from "@/lib/context/DashboardContext";
import BookingDatePicker from "@/components/common/BookingDatePicker";
import NumericInput from "@/components/common/NumericInput";
import { compressImageFile } from "@/lib/utils/imageCompression";
import type {
  BookingDayScheduleItem,
  BookingRecord,
  BookingStatus,
  HallName,
  PaymentMode,
} from "@/lib/mock/dashboard";
import {
  AC_SURCHARGE_PER_FLOOR,
  BASE_RENT_PER_FLOOR,
  DEFAULT_SECURITY_DEPOSIT,
  EVENT_TYPES,
  HALL_OPTIONS,
  calculateMultiDayScheduleTotals,
  countBookingDays,
  enumerateBookingDates,
  formatShortDate,
  getBookingHallForDate,
  getFloorCount,
  getHallAwaitingApprovalBooking,
  getHallDateConflict,
  getTodayISO,
  hallsConflict,
  isApprovedBookingSlot,
  isDateInPast,
  isDateInRange,
} from "@/lib/utils/bookings";

interface NewBookingFormProps {
  editBooking?: BookingRecord;
  initialDateISO?: string;
  initialHall?: HallName;
  initialCustomerId?: string;
  onSaved?: (receiptNo: string) => void;
}

const TIME_OPTIONS: string[] = (() => {
  const slots: string[] = [];
  const pushSlot = (slotIdx: number) => {
    const totalMins = slotIdx * 30;
    const h24 = Math.floor(totalMins / 60) % 24;
    const mins = totalMins % 60;
    const suffix = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    slots.push(`${String(h12).padStart(2, "0")}:${String(mins).padStart(2, "0")} ${suffix}`);
  };
  for (let i = 12; i < 48; i++) pushSlot(i);
  for (let i = 0; i < 12; i++) pushSlot(i);
  return slots;
})();

const TIME_PRESETS = [
  { label: "Full Day (10 AM – 10 PM)", start: "10:00 AM", end: "10:00 PM" },
  { label: "Morning (8 AM – 2 PM)", start: "08:00 AM", end: "02:00 PM" },
  { label: "Evening (5 PM – 11 PM)", start: "05:00 PM", end: "11:00 PM" },
] as const;

function normalizeTimeLabel(raw: string): string {
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return raw.trim();
  const hh = String(Number(match[1])).padStart(2, "0");
  return `${hh}:${match[2]} ${match[3].toUpperCase()}`;
}

function parseTimeToMinutes(label: string): number | null {
  const match = label.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  let hh = Number(match[1]) % 12;
  if (match[3].toUpperCase() === "PM") hh += 12;
  return hh * 60 + Number(match[2]);
}

function splitTiming(timing: string): { startTime: string; endTime: string } {
  const parts = timing.split(/–|-/).map((p) => p.trim());
  if (parts.length >= 2 && parts[0] && parts[1]) {
    return {
      startTime: normalizeTimeLabel(parts[0]),
      endTime: normalizeTimeLabel(parts[1]),
    };
  }
  return { startTime: "10:00 AM", endTime: "10:00 PM" };
}

function addOneDayISO(iso: string): string {
  const dt = new Date(`${iso}T00:00:00`);
  dt.setDate(dt.getDate() + 1);
  return dt.toISOString().slice(0, 10);
}

export default function NewBookingForm({
  editBooking,
  initialDateISO,
  initialHall,
  initialCustomerId,
  onSaved,
}: NewBookingFormProps) {
  const router = useRouter();
  const { role, isHydrated, systemSettings, applicants, bookings, tickets, addBooking, updateBooking, addApplicant } = useDashboard();

  const isEdit = Boolean(editBooking);
  const requiresBookingApproval =
    role !== "admin" &&
    (systemSettings.requireBookingAdminApproval || systemSettings.requireFreeUseAdminApproval);
  const initialTimes = splitTiming(editBooking?.timing || "10:00 AM – 10:00 PM");

  const initialCustomer = initialCustomerId
    ? applicants.find((a) => a.id === initialCustomerId)
    : undefined;

  const [customerName, setCustomerName] = useState(
    editBooking?.applicantName || initialCustomer?.name || ""
  );
  const [customerPhone, setCustomerPhone] = useState(
    editBooking?.phone || initialCustomer?.phone || ""
  );
  const customerPhoneInputRef = useRef<HTMLInputElement>(null);

  const isPresetEventType = (val?: string) =>
    Boolean(val && EVENT_TYPES.includes(val as (typeof EVENT_TYPES)[number]) && val !== "Others");

  const [eventType, setEventType] = useState(
    editBooking?.eventType
      ? isPresetEventType(editBooking.eventType)
        ? editBooking.eventType
        : "Others"
      : "Wedding"
  );
  const [customOccasion, setCustomOccasion] = useState(
    editBooking?.eventType && !isPresetEventType(editBooking.eventType)
      ? editBooking.eventType === "Others"
        ? ""
        : editBooking.eventType
      : ""
  );
  const defaultHall: HallName = editBooking?.hall || initialHall || "Ground + First Floor";
  const [hall, setHall] = useState<HallName>(defaultHall);
  const [isAC, setIsAC] = useState(editBooking ? editBooking.isAC : true);
  const [guests, setGuests] = useState(editBooking?.guests ?? 250);

  const todayISO = getTodayISO();

  const defaultStartISO = (() => {
    if (editBooking?.dateISO) return editBooking.dateISO;
    if (initialDateISO && initialDateISO >= todayISO) return initialDateISO;
    let candidate = todayISO;
    for (let i = 0; i < 60; i++) {
      if (getHallDateConflict(candidate, defaultHall, bookings, tickets).available) {
        return candidate;
      }
      candidate = addOneDayISO(candidate);
    }
    return todayISO;
  })();
  const [dateISO, setDateISO] = useState(defaultStartISO);
  const [isMultiDay, setIsMultiDay] = useState(
    Boolean(editBooking?.endDateISO && editBooking.endDateISO > editBooking.dateISO)
  );
  const [endDateISO, setEndDateISO] = useState(
    editBooking?.endDateISO || addOneDayISO(defaultStartISO)
  );
  const [dayScheduleOverrides, setDayScheduleOverrides] = useState<
    Record<string, { hall: HallName; isAC: boolean }>
  >(() => {
    const initial: Record<string, { hall: HallName; isAC: boolean }> = {};
    if (editBooking?.daySchedule) {
      for (const item of editBooking.daySchedule) {
        initial[item.dateISO] = { hall: item.hall, isAC: Boolean(item.isAC) };
      }
    }
    return initial;
  });
  const [startTime, setStartTime] = useState(initialTimes.startTime);
  const [endTime, setEndTime] = useState(initialTimes.endTime);

  const initialEditDays = editBooking
    ? countBookingDays(editBooking.dateISO, editBooking.endDateISO)
    : 1;
  const initialEditFloors = editBooking ? getFloorCount(editBooking.hall) : 2;
  const initialEditStdAc =
    editBooking?.isAC ? initialEditFloors * AC_SURCHARGE_PER_FLOOR * initialEditDays : 0;
  const initialManualAc =
    editBooking?.isFreeUse && editBooking.isAC
      ? editBooking.rent >= initialEditStdAc
        ? initialEditStdAc
        : editBooking.rent
      : 0;
  const initialManualHall =
    editBooking?.isFreeUse ? Math.max(0, editBooking.rent - initialManualAc) : 0;

  const [isFreeUse, setIsFreeUse] = useState(Boolean(editBooking?.isFreeUse));
  const [manualHallRent, setManualHallRent] = useState(initialManualHall);
  const [manualAcCharge, setManualAcCharge] = useState(initialManualAc);
  const [manualDeposit, setManualDeposit] = useState(
    editBooking?.isFreeUse ? editBooking.deposit : 0
  );
  const [paid, setPaid] = useState(editBooking?.paid ?? 5000);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(editBooking?.paymentMode || "UPI");
  const [status, setStatus] = useState<BookingStatus>(
    editBooking?.status || (role === "admin" ? "Confirmed" : "Awaiting approval")
  );
  const [notes, setNotes] = useState(editBooking?.notes || "");

  const [savedReceipt, setSavedReceipt] = useState<string | null>(null);
  const [savedStatus, setSavedStatus] = useState<BookingStatus | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showAdvanceErrorDialog, setShowAdvanceErrorDialog] = useState(false);
  const [unavailableDialogMessage, setUnavailableDialogMessage] = useState<string | null>(null);
  const [slipPhoto, setSlipPhoto] = useState<{ name: string; sizeKb: number; dataUrl: string } | null>(null);
  const [existingSlipUrl, setExistingSlipUrl] = useState<string | null>(null);
  const [slipCompressing, setSlipCompressing] = useState(false);
  const [slipError, setSlipError] = useState<string | null>(null);
  const [previewSlipOpen, setPreviewSlipOpen] = useState(false);
  const slipFileInputRef = useRef<HTMLInputElement>(null);
  const slipSectionRef = useRef<HTMLElement>(null);
  const hasManualDatePickRef = useRef(Boolean(editBooking || initialDateISO));
  const dateTimeSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const lookupKey = editBooking?.id || editBooking?.receiptNo;
    if (!lookupKey || !editBooking?.hasBookingSlip) return;
    let active = true;
    fetch(`/api/bookings/${encodeURIComponent(lookupKey)}/slip`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.slip?.dataUrl) {
          setExistingSlipUrl(data.slip.dataUrl);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [editBooking?.id, editBooking?.receiptNo, editBooking?.hasBookingSlip, editBooking?.bookingSlipName, editBooking?.bookingSlipSizeKb]);

  // Once live bookings hydrate, move untouched default start date off any newly loaded conflicts
  useEffect(() => {
    if (!isHydrated || isEdit || initialDateISO || hasManualDatePickRef.current) return;
    if (getHallDateConflict(dateISO, hall, bookings, tickets).available) return;
    let candidate = todayISO;
    for (let i = 0; i < 60; i++) {
      if (getHallDateConflict(candidate, hall, bookings, tickets).available) {
        setDateISO(candidate);
        setEndDateISO((prev) => (prev < candidate ? addOneDayISO(candidate) : prev));
        break;
      }
      candidate = addOneDayISO(candidate);
    }
  }, [bookings, dateISO, hall, initialDateISO, isEdit, isHydrated, tickets, todayISO]);

  const effectiveEndISO = isMultiDay && endDateISO >= dateISO ? endDateISO : undefined;
  const bookingDates = useMemo(
    () => enumerateBookingDates(dateISO, effectiveEndISO),
    [dateISO, effectiveEndISO]
  );
  const totalDays = Math.max(1, bookingDates.length || countBookingDays(dateISO, effectiveEndISO));

  const resolvedDaySchedule = useMemo<BookingDayScheduleItem[]>(() => {
    return bookingDates.map((dISO) => {
      const override = dayScheduleOverrides[dISO];
      return {
        dateISO: dISO,
        hall: override?.hall ?? hall,
        isAC: override !== undefined ? override.isAC : isAC,
      };
    });
  }, [bookingDates, dayScheduleOverrides, hall, isAC]);

  const isMultiDayScheduleActive = isMultiDay && resolvedDaySchedule.length > 1;

  const hallAvailability = useMemo(() => {
    return HALL_OPTIONS.map((optionHall) => {
      for (const dISO of bookingDates) {
        const conflict = getHallDateConflict(dISO, optionHall, bookings, tickets, editBooking?.id);
        if (!conflict.available) {
          return {
            hall: optionHall,
            available: false,
            note: `${formatShortDate(dISO)} · ${conflict.reason}`,
          };
        }
      }
      for (const dISO of bookingDates) {
        const awaiting = getHallAwaitingApprovalBooking(dISO, optionHall, bookings, editBooking?.id);
        if (awaiting) {
          return {
            hall: optionHall,
            available: true,
            note: `Available · Request #${awaiting.receiptNo} awaiting Admin approval`,
          };
        }
      }
      return {
        hall: optionHall,
        available: true,
        note: totalDays > 1 ? `Available all ${totalDays} days` : "Available",
      };
    });
  }, [bookings, tickets, editBooking?.id, bookingDates, totalDays]);

  const scheduleConflict = useMemo(() => {
    if (!isMultiDayScheduleActive) return null;
    for (const day of resolvedDaySchedule) {
      const res = getHallDateConflict(day.dateISO, day.hall, bookings, tickets, editBooking?.id);
      if (!res.available) {
        return { dateISO: day.dateISO, hall: day.hall, reason: res.reason };
      }
    }
    return null;
  }, [isMultiDayScheduleActive, resolvedDaySchedule, bookings, tickets, editBooking?.id]);

  const selectedHallStatus = useMemo(() => {
    if (isMultiDayScheduleActive) {
      if (scheduleConflict) {
        return {
          hall: scheduleConflict.hall,
          available: false,
          note: `${formatShortDate(scheduleConflict.dateISO)} · ${scheduleConflict.reason}`,
        };
      }
      return {
        hall: resolvedDaySchedule.some((d) => d.hall === "Ground + First Floor")
          ? ("Ground + First Floor" as HallName)
          : ("Ground Floor" as HallName),
        available: true,
        note: `All ${totalDays} scheduled days available`,
      };
    }
    return hallAvailability.find((h) => h.hall === hall);
  }, [isMultiDayScheduleActive, scheduleConflict, resolvedDaySchedule, totalDays, hallAvailability, hall]);

  const liveBaseRent = systemSettings.baseRentPerFloor ?? BASE_RENT_PER_FLOOR;
  const liveAcSurcharge = systemSettings.acSurchargePerFloor ?? AC_SURCHARGE_PER_FLOOR;
  const liveDefaultDeposit = systemSettings.defaultSecurityDeposit ?? DEFAULT_SECURITY_DEPOSIT;
  const liveElectricityRate =
    editBooking?.electricityRatePerUnit ?? systemSettings.electricityRatePerUnit ?? 15;

  const scheduleTotals = useMemo(
    () => calculateMultiDayScheduleTotals(resolvedDaySchedule, liveBaseRent, liveAcSurcharge),
    [resolvedDaySchedule, liveBaseRent, liveAcSurcharge]
  );

  const floorCount = getFloorCount(hall);
  const fixedHallRent = isMultiDayScheduleActive
    ? scheduleTotals.hallRent
    : floorCount * liveBaseRent;
  const fixedAcCharge = isMultiDayScheduleActive
    ? scheduleTotals.acCharge
    : isAC
    ? floorCount * liveAcSurcharge
    : 0;
  const effectiveHallRent = isFreeUse ? Number(manualHallRent || 0) : fixedHallRent;
  const effectiveAcCharge = isFreeUse ? Number(manualAcCharge || 0) : fixedAcCharge;
  const effectiveRent = effectiveHallRent + effectiveAcCharge;
  const effectiveDeposit = isFreeUse ? Number(manualDeposit || 0) : liveDefaultDeposit;
  const effectivePaid = Number(paid || 0);
  const totalCharge = effectiveRent + effectiveDeposit;
  const hasExcessAdvance = effectivePaid > totalCharge;
  const balanceDue = Math.max(0, totalCharge - effectivePaid);

  const dateRangeLabel = useMemo(() => {
    if (effectiveEndISO && effectiveEndISO > dateISO) {
      return `${formatShortDate(dateISO)} – ${formatShortDate(effectiveEndISO)}`;
    }
    return formatShortDate(dateISO);
  }, [dateISO, effectiveEndISO]);

  const handleSlipPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSlipError(null);
    if (!file.type.startsWith("image/")) {
      setSlipError("Please choose an image file (JPG, PNG, WEBP, HEIC) of the filled Booking Slip.");
      e.target.value = "";
      return;
    }
    setSlipCompressing(true);
    try {
      const compressed = await compressImageFile(file, { maxDimension: 1400, targetMaxKb: 240 });
      setSlipPhoto({
        name: compressed.name,
        sizeKb: compressed.sizeKb,
        dataUrl: compressed.dataUrl,
      });
      setFormError(null);
    } catch {
      setSlipError("Could not read this photo. Please try capturing or selecting a clearer image.");
    } finally {
      setSlipCompressing(false);
      e.target.value = "";
    }
  };

  const handleToggleFreeUse = (checked: boolean) => {
    setIsFreeUse(checked);
    if (checked) {
      setStatus("Awaiting approval");
      setManualHallRent(0);
      setManualAcCharge(0);
      setManualDeposit(0);
      setPaid(0);
    } else if (status === "Awaiting approval") {
      setStatus(requiresBookingApproval ? "Awaiting approval" : role === "admin" ? "Confirmed" : "Pending");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);

    if (!dateISO) {
      const msg = "Please select a start date.";
      setFormError(msg);
      setUnavailableDialogMessage(msg);
      return;
    }
    if (!isEdit && isDateInPast(dateISO)) {
      const msg =
        "Bookings cannot be scheduled for past dates. Please choose today or a future date.";
      setFormError(msg);
      setUnavailableDialogMessage(msg);
      return;
    }
    if (isMultiDay && endDateISO < dateISO) {
      const msg = "End date cannot be earlier than start date.";
      setFormError(msg);
      setUnavailableDialogMessage(msg);
      return;
    }
    if (selectedHallStatus && !selectedHallStatus.available) {
      const msg = `${hall} is already unavailable on ${dateRangeLabel} (${selectedHallStatus.note}). Please pick another date or hall.`;
      setFormError(msg);
      setUnavailableDialogMessage(msg);
      return;
    }

    const resolvedEventType =
      eventType === "Others" ? customOccasion.trim() : eventType;

    if (!resolvedEventType) {
      const msg = "Please specify occasion / details of occasion.";
      setFormError(msg);
      setUnavailableDialogMessage(msg);
      return;
    }

    const trimmedCustomerName = customerName.trim();
    if (!trimmedCustomerName) {
      setFormError("Please enter the customer's name.");
      return;
    }

    const trimmedCustomerPhone = customerPhone.trim();
    if (trimmedCustomerPhone.replace(/\D/g, "").length < 10) {
      setFormError("Please enter the customer's valid 10-digit mobile number.");
      customerPhoneInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      customerPhoneInputRef.current?.focus();
      return;
    }

    if (effectivePaid > totalCharge) {
      setShowAdvanceErrorDialog(true);
      setFormError(
        `Advance paid (₹${effectivePaid.toLocaleString("en-IN")}) cannot exceed the total booking amount (₹${totalCharge.toLocaleString("en-IN")}).`
      );
      return;
    }

    const hasSlipAttached = Boolean(
      slipPhoto?.dataUrl || existingSlipUrl || editBooking?.hasBookingSlip
    );
    if (!hasSlipAttached) {
      const msg =
        "Physical Booking Slip photo is mandatory. Please upload a photo of the signed form filled by the party.";
      setSlipError(msg);
      setFormError(msg);
      setUnavailableDialogMessage(msg);
      slipSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    const matchedApplicant = applicants.find(
      (a) => a.name.trim().toLowerCase() === trimmedCustomerName.toLowerCase()
    );

    let applicantId = "";
    let applicantName = trimmedCustomerName;
    let phone = "";

    if (
      editBooking &&
      trimmedCustomerName.toLowerCase() === editBooking.applicantName.trim().toLowerCase()
    ) {
      applicantId = editBooking.applicantId;
      applicantName = editBooking.applicantName;
      phone = trimmedCustomerPhone || editBooking.phone;
    } else if (matchedApplicant) {
      applicantId = matchedApplicant.id;
      applicantName = matchedApplicant.name;
      phone = trimmedCustomerPhone || matchedApplicant.phone;
    } else {
      const createdApplicant = addApplicant({
        name: trimmedCustomerName,
        phone: trimmedCustomerPhone,
        address: "Dhari, Gujarat",
        idProofMasked: "Verified at office",
        notes: "",
      });
      applicantId = createdApplicant.id;
      applicantName = createdApplicant.name;
      phone = createdApplicant.phone;
    }

    const formattedStart = formatShortDate(dateISO);
    const dateLabel =
      effectiveEndISO && effectiveEndISO > dateISO
        ? `${dateISO.slice(8, 10)}–${formatShortDate(effectiveEndISO)}`
        : formattedStart;
    const combinedTiming = `${startTime.trim() || "10:00 AM"} – ${endTime.trim() || "10:00 PM"}`;
    const baseTitle =
      totalDays > 1 ? `${resolvedEventType} (${totalDays} days)` : resolvedEventType;
    const eventTitle = isFreeUse
      ? `${baseTitle} (${effectiveRent === 0 ? "free use" : "trustee"})`
      : baseTitle;

    const needsAdminReview =
      role !== "admin" &&
      (systemSettings.requireBookingAdminApproval ||
        (isFreeUse && systemSettings.requireFreeUseAdminApproval));

    const resolvedSubmitStatus: BookingStatus = editBooking
      ? role !== "admin" && status === "Confirmed" && editBooking.status !== "Confirmed"
        ? editBooking.status
        : status
      : needsAdminReview
      ? "Awaiting approval"
      : role === "admin"
      ? status
      : status === "Confirmed"
      ? "Pending"
      : status;

    const summaryHall: HallName = isMultiDayScheduleActive
      ? resolvedDaySchedule.some((d) => d.hall === "Ground + First Floor")
        ? "Ground + First Floor"
        : "Ground Floor"
      : hall;
    const summaryIsAC = isMultiDayScheduleActive
      ? resolvedDaySchedule.some((d) => d.isAC)
      : isFreeUse
      ? isAC || effectiveAcCharge > 0
      : isAC;

    const payload = {
      eventTitle,
      eventType: resolvedEventType,
      applicantId,
      applicantName,
      phone,
      hall: summaryHall,
      isAC: summaryIsAC,
      daySchedule: isMultiDayScheduleActive ? resolvedDaySchedule : undefined,
      dateISO,
      endDateISO: effectiveEndISO,
      dateLabel,
      timing: combinedTiming,
      guests: Number(guests || 100),
      rent: effectiveRent,
      deposit: effectiveDeposit,
      paid: effectivePaid,
      status: resolvedSubmitStatus,
      isFreeUse,
      notes: notes.trim(),
      paymentMode,
      electricityRatePerUnit: liveElectricityRate,
      electricityWaived: isFreeUse,
      ...(slipPhoto ? { slipPhoto } : {}),
    };

    setIsSubmitting(true);
    try {
      if (editBooking) {
        const updated = await updateBooking(editBooking.id, payload);
        setSavedStatus(updated?.status || resolvedSubmitStatus);
        setSavedReceipt(editBooking.receiptNo);
        onSaved?.(editBooking.receiptNo);
      } else {
        const created = await addBooking(payload);
        setSavedStatus(created.status);
        setSavedReceipt(created.receiptNo);
        onSaved?.(created.receiptNo);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Could not save booking. Please check details and try again.";
      setFormError(msg);
      setUnavailableDialogMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (savedReceipt) {
    return (
      <div
        style={{
          backgroundColor: "#FFFFFF",
          border: "1.5px solid #BBF7D0",
          borderRadius: "20px",
          padding: "32px 24px",
        }}
        className="text-center max-w-lg mx-auto animate-check-pop shadow-sm"
      >
        <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto mb-3" />
        <h2 style={{ color: "#0B2A5B", fontSize: "20px", fontWeight: 700 }}>
          {isEdit
            ? `Booking Updated (#${savedReceipt})`
            : savedStatus === "Awaiting approval"
            ? `Booking Submitted for Admin Approval (#${savedReceipt})`
            : `Booking Saved (#${savedReceipt})`}
        </h2>
        <p style={{ color: "#5B6474", fontSize: "14px" }} className="mt-1.5">
          {isEdit
            ? "All changes have been saved and logged in the activity history."
            : savedStatus === "Awaiting approval"
            ? "Sent to the Admin approval queue. It will stay Awaiting approval until an Admin confirms it."
            : "The booking is now listed in Bookings and shown on the Calendar."}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
          <button
            type="button"
            onClick={() => router.push(`/bookings/${savedReceipt}`)}
            style={{
              minHeight: "44px",
              background: "linear-gradient(135deg, #071E47 0%, #0B2A5B 100%)",
              color: "#FFFFFF",
              borderRadius: "12px",
            }}
            className="interactive-btn px-5 py-2 text-[13.5px] font-semibold cursor-pointer"
          >
            View Booking #{savedReceipt}
          </button>
          <button
            type="button"
            onClick={() => {
              if (isEdit) {
                router.push("/bookings");
              } else {
                setSavedReceipt(null);
              }
            }}
            style={{
              minHeight: "44px",
              backgroundColor: "#FAF5EB",
              border: "1px solid #E2B544",
              color: "#0B2A5B",
              borderRadius: "12px",
            }}
            className="interactive-btn px-5 py-2 text-[13.5px] font-semibold cursor-pointer"
          >
            {isEdit ? "Back to Bookings" : "Add Another Booking"}
          </button>
        </div>
      </div>
    );
  }

  const eventTypeField = (
    <div>
      <label className="block text-[12.5px] font-semibold text-[#14213D] mb-1.5">
        Event Type *
      </label>
      <select aria-label="Event Type"
        value={eventType}
        onChange={(e) => setEventType(e.target.value)}
        style={{ minHeight: "44px" }}
        className="w-full rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] px-3.5 text-[13.5px] text-[#0B2A5B] font-medium focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
      >
        {EVENT_TYPES.map((type) => (
          <option key={type} value={type}>
            {type}
          </option>
        ))}
      </select>
      {eventType === "Others" && (
        <div className="mt-2.5 animate-tab-enter">
          <label className="block text-[12.5px] font-semibold text-[#14213D] mb-1.5">
            Specify occasion / Details of occasion *
          </label>
          <input
            aria-label="Specify occasion / Details of occasion"
            type="text"
            required
            maxLength={160}
            value={customOccasion}
            onChange={(e) => setCustomOccasion(e.target.value)}
            placeholder="e.g. Naming Ceremony, Khatna, Majlis, Dawat..."
            style={{ minHeight: "44px" }}
            className="w-full rounded-xl border border-[#E2B544] bg-[#FFFDF7] px-3.5 text-[13.5px] text-[#0B2A5B] font-medium focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
          />
        </div>
      )}
    </div>
  );

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* LEFT COLUMN — FORM CARDS */}
      <div className="lg:col-span-8 space-y-5">
        {formError && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-[#C62828] text-[13px] font-semibold animate-check-pop">
            {formError}
          </div>
        )}

        {/* 1. Customer & Event */}
        <section
          style={{
            backgroundColor: "#FFFFFF",
            border: "1.5px solid rgba(226, 181, 68, 0.35)",
            borderRadius: "18px",
            padding: "22px",
          }}
          className="animate-fade-up stagger-1 space-y-4"
        >
          <h2 style={{ color: "#0B2A5B", fontSize: "16.5px", fontWeight: 700 }}>
            Customer & Event
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[12.5px] font-semibold text-[#14213D] mb-1.5">
                Customer Name *
              </label>
              <input
                aria-label="Customer Name"
                type="text"
                required
                value={customerName}
                onChange={(e) => {
                  const val = e.target.value;
                  setCustomerName(val);
                  if (!customerPhone.trim()) {
                    const matched = applicants.find(
                      (a) => a.name.trim().toLowerCase() === val.trim().toLowerCase()
                    );
                    if (matched?.phone) {
                      setCustomerPhone(matched.phone);
                    }
                  }
                }}
                placeholder="Enter customer full name"
                style={{ minHeight: "44px" }}
                className="w-full rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] px-3.5 text-[13.5px] text-[#0B2A5B] font-medium focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-semibold text-[#14213D] mb-1.5">
                Mobile Number *
              </label>
              <input
                ref={customerPhoneInputRef}
                aria-label="Mobile Number"
                translate="no"
                type="tel"
                inputMode="tel"
                required
                maxLength={15}
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="e.g. 9876543210"
                style={{ minHeight: "44px" }}
                className="notranslate w-full rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] px-3.5 text-[13.5px] text-[#0B2A5B] font-medium focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {eventTypeField}

            <div>
              <label className="block text-[12.5px] font-semibold text-[#14213D] mb-1.5">
                Hall / Venue *
              </label>
              <select aria-label="Hall / Venue"
                value={hall}
                onChange={(e) => setHall(e.target.value as HallName)}
                style={{ minHeight: "44px" }}
                className="w-full rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] px-3.5 text-[13.5px] text-[#0B2A5B] font-medium focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
              >
                {HALL_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[12.5px] font-semibold text-[#14213D] mb-1.5">
                Expected Guests
              </label>
              <NumericInput
                aria-label="Expected Guests"
                min={10}
                emptyFallback={10}
                value={guests}
                onValueChange={setGuests}
                style={{ minHeight: "44px" }}
                className="w-full rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] px-3.5 text-[13.5px] font-semibold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#0B2A5B] cursor-pointer">
              <input
                type="checkbox"
                checked={isAC}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIsAC(checked);
                  if (isFreeUse && !checked) {
                    setManualAcCharge(0);
                  }
                }}
                className="w-4 h-4 accent-[#0B2A5B] rounded"
              />
              <span>
                With A.C. (+₹{(floorCount * liveAcSurcharge).toLocaleString("en-IN")})
              </span>
            </label>

            <label className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#0B2A5B] cursor-pointer">
              <input
                type="checkbox"
                checked={isFreeUse}
                onChange={(e) => handleToggleFreeUse(e.target.checked)}
                className="w-4 h-4 accent-[#0B2A5B] rounded"
              />
              <span>Free Community / Trustee Use (₹0 · manual pricing)</span>
            </label>
          </div>
        </section>

        {/* 2. Date & Time */}
        <section
          ref={dateTimeSectionRef}
          style={{
            backgroundColor: "#FFFFFF",
            border: "1.5px solid rgba(226, 181, 68, 0.35)",
            borderRadius: "18px",
            padding: "22px",
          }}
          className="animate-fade-up stagger-2 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 style={{ color: "#0B2A5B", fontSize: "16.5px", fontWeight: 700 }}>
              Date & Time
            </h2>
            <label className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#0B2A5B] cursor-pointer">
              <input
                type="checkbox"
                checked={isMultiDay}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIsMultiDay(checked);
                  if (checked && endDateISO <= dateISO) {
                    setEndDateISO(addOneDayISO(dateISO));
                  }
                }}
                className="w-4 h-4 accent-[#0B2A5B] rounded"
              />
              <span>Multi-day booking</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-[12.5px] font-semibold text-[#14213D] mb-1.5">
                Start Date
              </label>
              <BookingDatePicker
                value={dateISO}
                onChange={(next) => {
                  hasManualDatePickRef.current = true;
                  setDateISO(next);
                  setFormError(null);
                  if (isMultiDay && endDateISO < next) {
                    setEndDateISO(addOneDayISO(next));
                  }
                }}
                hall={hall}
                bookings={bookings}
                tickets={tickets}
                excludeBookingId={editBooking?.id}
                minDateISO={isEdit ? undefined : todayISO}
                disablePastDates={!isEdit}
                ariaLabel="Start Date"
              />
            </div>

            {isMultiDay && (
              <div>
                <label className="block text-[12.5px] font-semibold text-[#14213D] mb-1.5">
                  End Date
                </label>
                <BookingDatePicker
                  value={endDateISO}
                  onChange={(next) => {
                    hasManualDatePickRef.current = true;
                    setEndDateISO(next);
                    setFormError(null);
                  }}
                  hall={hall}
                  bookings={bookings}
                  tickets={tickets}
                  excludeBookingId={editBooking?.id}
                  minDateISO={dateISO || todayISO}
                  rangeStartISO={dateISO}
                  disablePastDates={!isEdit}
                  ariaLabel="End Date"
                />
              </div>
            )}

            <div>
              <label className="block text-[12.5px] font-semibold text-[#14213D] mb-1.5">
                Start Time
              </label>
              <div className="relative flex items-center">
                <Clock className="w-4 h-4 text-[#C9971C] absolute left-3.5 pointer-events-none" />
                <select
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  aria-label="Start Time"
                  style={{ minHeight: "44px" }}
                  className="notranslate w-full rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] pl-10 pr-3.5 text-[13.5px] font-semibold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544] cursor-pointer"
                >
                  {!TIME_OPTIONS.includes(startTime) && (
                    <option value={startTime}>{startTime}</option>
                  )}
                  {TIME_OPTIONS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[12.5px] font-semibold text-[#14213D] mb-1.5">
                End Time
              </label>
              <div className="relative flex items-center">
                <Clock className="w-4 h-4 text-[#C9971C] absolute left-3.5 pointer-events-none" />
                <select
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  aria-label="End Time"
                  style={{ minHeight: "44px" }}
                  className="notranslate w-full rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] pl-10 pr-3.5 text-[13.5px] font-semibold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544] cursor-pointer"
                >
                  {!TIME_OPTIONS.includes(endTime) && <option value={endTime}>{endTime}</option>}
                  {TIME_OPTIONS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Multi-Day Per-Date Floor & A.C. Schedule (only shown when Multi-day is selected) */}
          {isMultiDayScheduleActive && (
            <div className="rounded-xl border border-[#E2B544]/50 bg-[#FAF7F2] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[13px] font-bold text-[#0B2A5B]">
                    Day-Wise Floor &amp; A.C. Selection ({scheduleTotals.days.length} days)
                  </div>
                  <div className="text-[11.5px] text-[#5B6474]">
                    Pick which floor(s) and whether A.C. is needed for each day individually.
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {scheduleTotals.days.map((day, idx) => {
                  const dayConflict = getHallDateConflict(
                    day.dateISO,
                    day.hall,
                    bookings,
                    tickets,
                    editBooking?.id
                  );
                  return (
                    <div
                      key={day.dateISO}
                      className={`rounded-xl border bg-white p-2.5 sm:px-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                        dayConflict.available ? "border-[#E5D9BF]" : "border-[#FECACA] bg-[#FEF2F2]/60"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-bold text-[#0B2A5B]">
                          Day {idx + 1} ·{" "}
                          <span translate="no" className="notranslate">
                            {formatShortDate(day.dateISO)}
                          </span>
                        </div>
                        <div
                          className={`text-[11px] font-semibold ${
                            dayConflict.available ? "text-[#15803D]" : "text-[#C62828]"
                          }`}
                        >
                          {dayConflict.available ? "Available" : dayConflict.reason}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <select
                          aria-label={`Floor for Day ${idx + 1}`}
                          value={day.hall}
                          onChange={(e) => {
                            const nextHall = e.target.value as HallName;
                            setDayScheduleOverrides((prev) => ({
                              ...prev,
                              [day.dateISO]: { hall: nextHall, isAC: day.isAC },
                            }));
                            setFormError(null);
                          }}
                          className="h-9 rounded-lg border border-[#E5D9BF] bg-[#FAF7F2] px-2.5 text-[12.5px] font-semibold text-[#0B2A5B]"
                        >
                          {HALL_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>

                        <label className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-lg border border-[#E5D9BF] bg-[#FAF7F2] text-[12px] font-semibold text-[#0B2A5B] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={day.isAC}
                            onChange={(e) => {
                              const nextAC = e.target.checked;
                              setDayScheduleOverrides((prev) => ({
                                ...prev,
                                [day.dateISO]: { hall: day.hall, isAC: nextAC },
                              }));
                            }}
                            className="w-3.5 h-3.5 accent-[#0B2A5B]"
                          />
                          <span>With A.C.</span>
                        </label>

                        {!isFreeUse && (
                          <span
                            translate="no"
                            className="notranslate text-[12.5px] font-extrabold text-[#0B2A5B] min-w-[72px] text-right"
                          >
                            ₹{day.dayTotal.toLocaleString("en-IN")}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11.5px] font-semibold text-[#5B6474] mr-0.5">
                Quick slots:
              </span>
              {TIME_PRESETS.map((preset) => {
                const isSelected = startTime === preset.start && endTime === preset.end;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setStartTime(preset.start);
                      setEndTime(preset.end);
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold border cursor-pointer transition-all ${
                      isSelected
                        ? "bg-[#0B2A5B] text-white border-[#0B2A5B]"
                        : "bg-[#FAF7F2] text-[#0B2A5B] border-[#E5D9BF] hover:border-[#E2B544]"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {(() => {
              const sMin = parseTimeToMinutes(startTime);
              const eMin = parseTimeToMinutes(endTime);
              if (sMin !== null && eMin !== null && eMin <= sMin && !isMultiDay) {
                return (
                  <span className="text-[11.5px] font-semibold text-[#92400E]">
                    End time is after midnight (or select End Date via Multi-day).
                  </span>
                );
              }
              return null;
            })()}
          </div>

          {/* Mobile inline availability status banner (matches 5.7) */}
          {selectedHallStatus && (
            <div
              className={`lg:hidden flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-[13px] font-semibold border ${
                selectedHallStatus.available
                  ? "bg-[#ECFDF5] border-[#BBF7D0] text-[#15803D]"
                  : "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
              }`}
            >
              {selectedHallStatus.available ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>
                {selectedHallStatus.hall}: {selectedHallStatus.note}
              </span>
            </div>
          )}
        </section>

        {/* 3. Charges & Payment */}
        <section
          style={{
            backgroundColor: "#FFFFFF",
            border: "1.5px solid rgba(226, 181, 68, 0.35)",
            borderRadius: "18px",
            padding: "22px",
          }}
          className="animate-fade-up stagger-3 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 style={{ color: "#0B2A5B", fontSize: "16.5px", fontWeight: 700 }}>
              Charges & Payment
            </h2>
            {isFreeUse ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-[#1D4ED8] text-[11.5px] font-semibold">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Manual pricing · Admin approval required</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAF5EB] border border-[#EFE4CC] text-[#5B6474] text-[11.5px] font-semibold">
                <Lock className="w-3 h-3" />
                <span>Fixed pricing</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="flex items-center gap-1 text-[12.5px] font-semibold text-[#14213D] mb-1.5">
                {!isFreeUse && <Lock className="w-3 h-3 text-[#5B6474]" />}
                <span>Hall Rent (₹)</span>
              </label>
              <NumericInput
                aria-label="Hall Rent (₹)"
                min={0}
                disabled={!isFreeUse}
                placeholder="0"
                blankWhenZero={isFreeUse}
                value={isFreeUse ? manualHallRent : effectiveHallRent}
                onValueChange={(val) => setManualHallRent(Math.max(0, val))}
                onBlur={() => {
                  if (effectivePaid > totalCharge) setShowAdvanceErrorDialog(true);
                }}
                style={{ minHeight: "44px" }}
                className="w-full rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] px-3.5 text-[14px] font-bold text-[#0B2A5B] disabled:bg-[#F3EFE6] disabled:text-[#0B2A5B]/80 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
              />
            </div>

            <div>
              <label className="flex items-center gap-1 text-[12.5px] font-semibold text-[#14213D] mb-1.5">
                {!isFreeUse && <Lock className="w-3 h-3 text-[#5B6474]" />}
                <span>A.C. Charges (₹)</span>
              </label>
              <NumericInput
                aria-label="A.C. Charges (₹)"
                min={0}
                disabled={!isFreeUse}
                placeholder="0"
                blankWhenZero={isFreeUse}
                value={isFreeUse ? manualAcCharge : effectiveAcCharge}
                onValueChange={(val) => {
                  const next = Math.max(0, val);
                  setManualAcCharge(next);
                  if (next > 0 && !isAC) setIsAC(true);
                }}
                onBlur={() => {
                  if (effectivePaid > totalCharge) setShowAdvanceErrorDialog(true);
                }}
                style={{ minHeight: "44px" }}
                className="w-full rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] px-3.5 text-[14px] font-bold text-[#0B2A5B] disabled:bg-[#F3EFE6] disabled:text-[#0B2A5B]/80 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
              />
            </div>

            <div>
              <label className="flex items-center gap-1 text-[12.5px] font-semibold text-[#14213D] mb-1.5">
                {!isFreeUse && <Lock className="w-3 h-3 text-[#5B6474]" />}
                <span>Security Deposit (₹)</span>
              </label>
              <NumericInput
                aria-label="Security Deposit (₹)"
                min={0}
                disabled={!isFreeUse}
                placeholder="0"
                blankWhenZero={isFreeUse}
                value={isFreeUse ? manualDeposit : effectiveDeposit}
                onValueChange={(val) => setManualDeposit(Math.max(0, val))}
                onBlur={() => {
                  if (effectivePaid > totalCharge) setShowAdvanceErrorDialog(true);
                }}
                style={{ minHeight: "44px" }}
                className="w-full rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] px-3.5 text-[14px] font-bold text-[#0B2A5B] disabled:bg-[#F3EFE6] disabled:text-[#0B2A5B]/80 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-semibold text-[#14213D] mb-1.5">
                {isEdit ? "Paid So Far (₹)" : "Advance Paid (₹)"}
              </label>
              <NumericInput
                aria-label={isEdit ? "Paid So Far (₹)" : "Advance Paid (₹)"}
                min={0}
                placeholder="0"
                blankWhenZero
                value={paid}
                onValueChange={(val) => setPaid(Math.max(0, val))}
                onBlur={() => {
                  if (effectivePaid > totalCharge) setShowAdvanceErrorDialog(true);
                }}
                style={{ minHeight: "44px" }}
                className={`w-full rounded-xl border bg-[#FAF7F2] px-3.5 text-[14px] font-bold focus:outline-none focus:ring-2 ${
                  hasExcessAdvance
                    ? "border-[#C62828] text-[#C62828] focus:ring-[#C62828]"
                    : "border-[#E5D9BF] text-[#15803D] focus:ring-[#E2B544]"
                }`}
              />
            </div>
          </div>

          {hasExcessAdvance && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#C62828] text-[12.5px] font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Advance paid (
                <span translate="no" className="notranslate">
                  ₹{effectivePaid.toLocaleString("en-IN")}
                </span>
                ) cannot exceed total booking amount (
                <span translate="no" className="notranslate">
                  ₹{totalCharge.toLocaleString("en-IN")}
                </span>
                ).
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE4CC] text-[12px] text-[#5B6474]">
            {isFreeUse ? (
              <span key="manual-pricing-note">
                Manual pricing unlocked — enter custom amounts for Hall Rent, A.C. Charges, and
                Security Deposit above.
              </span>
            ) : isMultiDayScheduleActive ? (
              <span key="multiday-pricing-note" className="leading-relaxed">
                <span>Multi-day schedule: </span>
                <span translate="no" className="notranslate font-semibold text-[#0B2A5B]">
                  {scheduleTotals.days
                    .map(
                      (d, idx) =>
                        `Day ${idx + 1} (${d.hall === "Ground + First Floor" ? "2F" : "1F"}${d.isAC ? "+AC" : ""}): ₹${d.dayTotal.toLocaleString("en-IN")}`
                    )
                    .join(" + ")}
                </span>
                {" + Deposit "}
                <span translate="no" className="notranslate font-semibold text-[#0B2A5B]">
                  ₹{liveDefaultDeposit.toLocaleString("en-IN")}
                </span>
                {" = "}
                <strong translate="no" className="notranslate text-[#0B2A5B]">
                  ₹{totalCharge.toLocaleString("en-IN")}
                </strong>
                {". Electricity billed separately at "}
                <strong translate="no" className="notranslate text-[#0B2A5B]">
                  ₹{liveElectricityRate}/unit
                </strong>
                {"."}
              </span>
            ) : (
              <span key="fixed-pricing-note" className="leading-relaxed">
                <span>{floorCount === 2 ? "Double floor" : "Single floor"} </span>
                <span translate="no" className="notranslate font-semibold text-[#0B2A5B]">
                  ₹{(floorCount * liveBaseRent).toLocaleString("en-IN")}
                </span>
                {isAC ? (
                  <span key="ac-on">
                    {" + A.C. "}
                    <span translate="no" className="notranslate font-semibold text-[#0B2A5B]">
                      ₹{(floorCount * liveAcSurcharge).toLocaleString("en-IN")}
                    </span>
                  </span>
                ) : (
                  <span key="ac-off"> (Non-A.C.)</span>
                )}
                {" + Deposit "}
                <span translate="no" className="notranslate font-semibold text-[#0B2A5B]">
                  ₹{liveDefaultDeposit.toLocaleString("en-IN")}
                </span>
                {" = "}
                <strong translate="no" className="notranslate text-[#0B2A5B]">
                  ₹{totalCharge.toLocaleString("en-IN")}
                </strong>
                {". Electricity billed separately at "}
                <strong translate="no" className="notranslate text-[#0B2A5B]">
                  ₹{liveElectricityRate}/unit
                </strong>
                {" (opening & closing meter recorded on event day, deducted from deposit)."}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[12.5px] font-semibold text-[#14213D] mb-1.5">
                Payment Mode
              </label>
              <select aria-label="Payment Mode"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                style={{ minHeight: "44px" }}
                className="w-full rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] px-3.5 text-[13.5px] text-[#0B2A5B] font-medium focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
              >
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>

            <div className="sm:hidden flex items-center justify-between px-4 py-3 rounded-xl bg-[#FEF5DD] border border-[#F4DD9D]">
              <span className="text-[13px] font-bold text-[#0B2A5B]">Balance Due</span>
              <span translate="no" className="notranslate text-[18px] font-extrabold text-[#0B2A5B]">
                ₹{balanceDue.toLocaleString("en-IN")}
              </span>
            </div>
          </div>
        </section>

        {/* 4. Physical Booking Slip Photo (Mandatory) */}
        <section
          ref={slipSectionRef}
          style={{
            backgroundColor: "#FFFFFF",
            border: slipError
              ? "1.5px solid #DC2626"
              : "1.5px solid rgba(226, 181, 68, 0.45)",
            borderRadius: "18px",
            padding: "22px",
          }}
          className="animate-fade-up stagger-4 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 style={{ color: "#0B2A5B", fontSize: "16.5px", fontWeight: 700 }}>
                Physical Booking Slip Photo <span className="text-red-600">*</span>
              </h2>
              <p className="text-[12.5px] text-[#5B6880] mt-0.5">
                Mandatory: upload a clear photo of the signed paper Booking Slip filled by the party at the office. Admin verifies this before approving.
              </p>
            </div>
            {slipPhoto || existingSlipUrl || editBooking?.hasBookingSlip ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[12px] font-bold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {slipPhoto ? `Attached · ${slipPhoto.sizeKb} KB` : "Attached · On File"}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-3 py-1 text-[11.5px] font-bold text-red-700">
                Mandatory *
              </span>
            )}
          </div>

          <input
            ref={slipFileInputRef}
            type="file"
            accept="image/*"
            onChange={handleSlipPhotoChange}
            className="hidden"
          />

          {slipPhoto || existingSlipUrl ? (
            <div className="rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] p-3.5 flex flex-col sm:flex-row sm:items-center gap-4">
              <button
                type="button"
                onClick={() => setPreviewSlipOpen(true)}
                className="relative group h-28 w-full sm:w-40 shrink-0 rounded-xl overflow-hidden border border-[#E5D9BF] bg-white"
              >
                <img
                  src={slipPhoto?.dataUrl || existingSlipUrl || ""}
                  alt="Physical Booking Slip"
                  className="h-full w-full object-cover"
                />
                <span className="absolute inset-0 bg-[#0B2A5B]/0 group-hover:bg-[#0B2A5B]/35 transition flex items-center justify-center">
                  <ZoomIn className="h-5 w-5 text-white opacity-0 group-hover:opacity-100 transition" />
                </span>
              </button>

              <div className="min-w-0 flex-1 space-y-2">
                <div>
                  <p className="text-[13.5px] font-bold text-[#0B2A5B] truncate">
                    {slipPhoto?.name || editBooking?.bookingSlipName || "Physical Booking Slip"}
                  </p>
                  <p className="text-[12px] text-[#5B6880]">
                    {slipPhoto
                      ? `Compressed to ${slipPhoto.sizeKb} KB · Ready to attach`
                      : `Saved copy (${editBooking?.bookingSlipSizeKb || 0} KB)`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewSlipOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#0B2A5B]/20 bg-white px-3 py-1.5 text-[12px] font-semibold text-[#0B2A5B] hover:bg-[#0B2A5B]/5"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                    View Full Slip
                  </button>
                  <button
                    type="button"
                    onClick={() => slipFileInputRef.current?.click()}
                    disabled={slipCompressing}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2A5B] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#081F44] disabled:opacity-60"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {slipCompressing ? "Compressing..." : "Replace Photo"}
                  </button>
                  {slipPhoto && (
                    <button
                      type="button"
                      onClick={() => {
                        setSlipPhoto(null);
                        setSlipError(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[12px] font-semibold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => slipFileInputRef.current?.click()}
              disabled={slipCompressing}
              className="w-full rounded-xl border-2 border-dashed border-[#D6C296] bg-[#FAF7F2] hover:bg-[#FEF9EC] hover:border-[#0B2A5B]/40 transition px-5 py-6 flex flex-col items-center justify-center text-center gap-2"
            >
              <div className="h-11 w-11 rounded-full bg-[#0B2A5B]/10 text-[#0B2A5B] flex items-center justify-center">
                <Camera className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[14px] font-bold text-[#0B2A5B]">
                  {slipCompressing ? "Compressing photo..." : "Take Photo or Upload Booking Slip"}
                </p>
                <p className="text-[12px] text-[#5B6880] mt-0.5">
                  Physical form signed by the applicant · JPG, PNG or phone camera photo
                </p>
              </div>
            </button>
          )}

          {slipError && (
            <p className="text-[12.5px] font-semibold text-red-600 flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {slipError}
            </p>
          )}

          {previewSlipOpen && (slipPhoto?.dataUrl || existingSlipUrl) && typeof document !== "undefined"
            ? createPortal(
                <div
                  className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/80 p-4"
                  onClick={() => setPreviewSlipOpen(false)}
                >
                  <div
                    className="relative max-w-3xl w-full rounded-2xl bg-white p-3 shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between px-1 pb-2.5">
                      <span className="text-[14px] font-bold text-[#0B2A5B] truncate">
                        {slipPhoto?.name || editBooking?.bookingSlipName || "Physical Booking Slip"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPreviewSlipOpen(false)}
                        className="rounded-lg p-1.5 text-[#5B6880] hover:bg-gray-100"
                        aria-label="Close slip preview"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                    <img
                      src={slipPhoto?.dataUrl || existingSlipUrl || ""}
                      alt="Physical Booking Slip Full Preview"
                      className="max-h-[78vh] w-full rounded-xl object-contain bg-[#FAF7F2]"
                    />
                  </div>
                </div>,
                document.body
              )
            : null}
        </section>

        {/* 5. Notes & Special Instructions */}
        <section
          style={{
            backgroundColor: "#FFFFFF",
            border: "1.5px solid rgba(226, 181, 68, 0.35)",
            borderRadius: "18px",
            padding: "22px",
          }}
          className="animate-fade-up stagger-4 space-y-3"
        >
          <h2 style={{ color: "#0B2A5B", fontSize: "16.5px", fontWeight: 700 }}>
            Notes & Special Instructions
          </h2>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Stage decoration, kitchen access, separate seating, generator backup..."
            className="w-full rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] p-3.5 text-[13.5px] text-[#14213D] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
          />
        </section>
      </div>

      {/* RIGHT COLUMN — LIVE AVAILABILITY + NAVY SUMMARY PANEL */}
      <div className="lg:col-span-4 space-y-5 lg:sticky lg:top-[76px]">
        {/* Live Availability Panel */}
        <section
          style={{
            backgroundColor: "#FFFFFF",
            border: "1.5px solid rgba(226, 181, 68, 0.35)",
            borderRadius: "18px",
            padding: "20px",
          }}
          className="space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 style={{ color: "#0B2A5B", fontSize: "15px", fontWeight: 700 }}>
              Availability · {dateRangeLabel}
            </h3>
            <Calendar className="w-4 h-4 text-[#C9971C] shrink-0" />
          </div>

          <div className="space-y-2">
            {hallAvailability.map((item) => {
              const isSelected = item.hall === hall;
              return (
                <div
                  key={item.hall}
                  style={{
                    borderRadius: "12px",
                    padding: "10px 12px",
                  }}
                  className={`flex items-start gap-2.5 text-[12.5px] border transition-all ${
                    item.available
                      ? "bg-[#ECFDF5] border-[#BBF7D0] text-[#14532D]"
                      : "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
                  } ${isSelected ? "ring-2 ring-[#0B2A5B]/25" : ""}`}
                >
                  {item.available ? (
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="font-bold">
                      {item.hall}
                      {isSelected ? " (Selected)" : ""}
                    </div>
                    <div className="text-[11.5px] opacity-90">{item.note}</div>
                  </div>
                </div>
              );
            })}
          </div>

          <Link
            href="/calendar"
            className="tap inline-flex items-center gap-1 text-[12.5px] font-bold text-[#0B2A5B] hover:text-[#C9971C] pt-1"
          >
            <span>Open calendar</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </section>

        {/* Navy Booking Summary Card */}
        <section
          style={{
            background: "linear-gradient(160deg, #071E47 0%, #0B2A5B 100%)",
            border: "1.5px solid rgba(226, 181, 68, 0.45)",
            borderRadius: "18px",
            padding: "22px",
            color: "#FFFFFF",
          }}
          className="space-y-4 shadow-lg"
        >
          <h3 className="text-[16px] font-bold text-white">Booking Summary</h3>

          <div className="space-y-2.5 text-[13px] border-b border-white/15 pb-3.5">
            <div className="flex justify-between text-white/85">
              <span>
                Hall rent{" "}
                {totalDays > 1 ? (
                  <span translate="no" className="notranslate">
                    ({totalDays} days)
                  </span>
                ) : null}
              </span>
              <span translate="no" className="notranslate font-semibold text-white">
                {effectiveHallRent === 0 && isFreeUse
                  ? "Free (₹0)"
                  : `₹${effectiveHallRent.toLocaleString("en-IN")}`}
              </span>
            </div>
            <div className="flex justify-between text-white/85">
              <span>A.C. charges</span>
              <span translate="no" className="notranslate font-semibold text-white">
                ₹{effectiveAcCharge.toLocaleString("en-IN")}
              </span>
            </div>
            <div className="flex justify-between text-white/85">
              <span>Security deposit (refundable)</span>
              <span translate="no" className="notranslate font-semibold text-white">
                ₹{effectiveDeposit.toLocaleString("en-IN")}
              </span>
            </div>
            <div className="flex justify-between text-white/85">
              <span>{isEdit ? "Paid so far" : "Advance paid"}</span>
              <span translate="no" className="notranslate font-semibold text-white">
                − ₹{effectivePaid.toLocaleString("en-IN")}
              </span>
            </div>
            <div className="flex justify-between items-center text-white/85 pt-0.5">
              <span>Physical Booking Slip *</span>
              {slipPhoto || existingSlipUrl || editBooking?.hasBookingSlip ? (
                <span className="text-[12px] font-bold text-emerald-300">Attached</span>
              ) : (
                <span className="text-[12px] font-bold text-[#F7E6A9]">Mandatory</span>
              )}
            </div>
          </div>

          <div className="flex items-baseline justify-between">
            <span className="text-[13.5px] font-semibold text-white/90">Balance due</span>
            <span translate="no" className="notranslate text-[24px] font-extrabold text-[#F4CF6A]">
              ₹{balanceDue.toLocaleString("en-IN")}
            </span>
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-white/80 mb-1.5">
              Status
            </label>
            {!isEdit &&
            role !== "admin" &&
            (systemSettings.requireBookingAdminApproval ||
              (isFreeUse && systemSettings.requireFreeUseAdminApproval)) ? (
              <div className="w-full rounded-xl bg-amber-500/20 border border-amber-300/40 px-3.5 py-2.5 text-[13px] font-bold text-[#F7E6A9]">
                Awaiting Admin approval (required before confirmation)
              </div>
            ) : (
              <select aria-label="Status"
                value={status}
                onChange={(e) => setStatus(e.target.value as BookingStatus)}
                style={{ minHeight: "42px" }}
                className="w-full rounded-xl bg-white px-3.5 text-[13.5px] font-bold text-[#0B2A5B] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
              >
                <option value="Awaiting approval">Awaiting approval</option>
                <option value="Pending">Pending</option>
                {(role === "admin" || (isEdit && editBooking?.status === "Confirmed")) && (
                  <option value="Confirmed">Confirmed</option>
                )}
                {isEdit && <option value="Completed">Completed</option>}
                {isEdit && role === "admin" && <option value="Cancelled">Cancelled</option>}
              </select>
            )}
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="submit"
              disabled={isSubmitting}
              style={{
                minHeight: "46px",
                background: "linear-gradient(135deg, #F7E6A9 0%, #E2B544 55%, #C9971C 100%)",
                color: "#041535",
                borderRadius: "12px",
                opacity: isSubmitting ? 0.7 : 1,
              }}
              className="interactive-btn w-full text-[14px] font-bold cursor-pointer"
            >
              {isSubmitting
                ? "Submitting..."
                : isEdit
                ? "Update Booking"
                : role !== "admin" && requiresBookingApproval
                ? "Submit for Admin Approval"
                : "Submit Request"}
            </button>

            <Link
              href={editBooking ? `/bookings/${editBooking.receiptNo}` : "/bookings"}
              style={{ minHeight: "44px" }}
              className="w-full rounded-xl border border-white/25 text-white/90 hover:bg-white/10 text-[13.5px] font-semibold inline-flex items-center justify-center transition-colors"
            >
              Cancel
            </Link>
          </div>
        </section>
      </div>

      {unavailableDialogMessage && typeof document !== "undefined" && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="unavailable-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[1px]"
        >
          <div className="bg-white rounded-2xl border-2 border-[#FECACA] max-w-md w-full p-6 shadow-2xl space-y-4 animate-check-pop">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-[#C62828]" />
              </div>
              <div>
                <h3
                  id="unavailable-dialog-title"
                  className="text-[17px] font-bold text-[#991B1B]"
                >
                  {unavailableDialogMessage.toLowerCase().includes("booking slip")
                    ? "Booking Slip Photo Required"
                    : unavailableDialogMessage.toLowerCase().includes("occasion")
                    ? "Occasion Details Required"
                    : "Selected Date Unavailable"}
                </h3>
                <p className="text-[13.5px] font-semibold text-[#7F1D1D] mt-1.5 leading-relaxed">
                  {unavailableDialogMessage}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setUnavailableDialogMessage(null)}
                className="px-4 py-2.5 rounded-xl border border-[#EFE4CC] text-[#5B6474] text-[13px] font-bold hover:bg-[#FAF5EB] cursor-pointer"
              >
                Close
              </button>
              {unavailableDialogMessage.toLowerCase().includes("booking slip") ? (
                <button
                  type="button"
                  onClick={() => {
                    setUnavailableDialogMessage(null);
                    slipSectionRef.current?.scrollIntoView({
                      behavior: "smooth",
                      block: "center",
                    });
                    slipFileInputRef.current?.click();
                  }}
                  className="interactive-btn px-4 py-2.5 rounded-xl bg-[#0B2A5B] text-white text-[13px] font-bold cursor-pointer"
                >
                  Upload Booking Slip
                </button>
              ) : (
                !unavailableDialogMessage.toLowerCase().includes("occasion") && (
                  <button
                    type="button"
                    onClick={() => {
                      setUnavailableDialogMessage(null);
                      dateTimeSectionRef.current?.scrollIntoView({
                        behavior: "smooth",
                        block: "center",
                      });
                    }}
                    className="interactive-btn px-4 py-2.5 rounded-xl bg-[#0B2A5B] text-white text-[13px] font-bold cursor-pointer"
                  >
                    Choose Another Date / Hall
                  </button>
                )
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {showAdvanceErrorDialog && typeof document !== "undefined" && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="advance-error-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[1px]"
        >
          <div className="bg-white rounded-2xl border border-[#FECACA] max-w-md w-full p-6 shadow-2xl space-y-4 animate-check-pop">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-[#C62828]" />
              </div>
              <div>
                <h3
                  id="advance-error-dialog-title"
                  className="text-[17px] font-bold text-[#0B2A5B]"
                >
                  Invalid Advance Amount
                </h3>
                <p className="text-[13.5px] text-[#5B6474] mt-1">
                  Advance paid cannot be more than the total booking amount. Please reduce the
                  advance or update the charges.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#FAF7F2] border border-[#EFE4CC] p-3.5 space-y-1.5 text-[13px]">
              <div className="flex justify-between">
                <span className="text-[#5B6474]">Total Booking Amount</span>
                <span className="font-bold text-[#0B2A5B]">
                  ₹{totalCharge.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5B6474]">Advance Paid Entered</span>
                <span className="font-bold text-[#C62828]">
                  ₹{effectivePaid.toLocaleString("en-IN")}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowAdvanceErrorDialog(false)}
                className="px-4 py-2.5 rounded-xl border border-[#EFE4CC] text-[#0B2A5B] text-[13px] font-bold hover:bg-[#FAF5EB] cursor-pointer"
              >
                Edit Manually
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaid(totalCharge);
                  setFormError(null);
                  setShowAdvanceErrorDialog(false);
                }}
                className="interactive-btn px-4 py-2.5 rounded-xl bg-[#0B2A5B] text-white text-[13px] font-bold cursor-pointer"
              >
                Set Advance to ₹{totalCharge.toLocaleString("en-IN")}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </form>
  );
}
