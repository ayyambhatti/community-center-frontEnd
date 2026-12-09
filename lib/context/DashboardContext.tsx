"use client";

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  useSyncExternalStore,
  ReactNode,
} from "react";
import {
  CENTRE_COORDINATES,
  GEOFENCE_RADIUS_METERS,
  clearGeofenceOutState,
  formatDistanceMeters,
  getGeofenceOutStorageKey,
} from "@/lib/utils/geofence";
import {
  BASE_RENT_PER_FLOOR,
  AC_SURCHARGE_PER_FLOOR,
  DEFAULT_SECURITY_DEPOSIT,
  getIstTimeLabel,
  getTodayISO,
  sortAttendancePunchesNewestFirst,
} from "@/lib/utils/bookings";
import {
  getBrowserDeviceLabel,
  getOrCreateDeviceId,
  tryGetGrantedCoordinates,
} from "@/lib/utils/device";
import {
  ActionItem,
  ApplicantRecord,
  ApprovalItem,
  AuditLogEntry,
  BookingRecord,
  BookingStatus,
  DepositRefundRecord,
  ExpenseRecord,
  HallCheckItem,
  INITIAL_HALL_CHECK_ITEMS,
  INITIAL_ROLE_PERMISSIONS,
  MaintenanceTicket,
  NotificationRecord,
  PaymentMode,
  PaymentRecord,
  RolePermissionItem,
  SessionLocationPingResult,
  StaffAttendanceLogEntry,
  StaffAttendanceRecord,
  SystemUser,
  UserSessionRecord,
} from "@/lib/mock/dashboard";

interface CompletedRecord {
  item: ActionItem;
  message: string;
}

export interface MyAttendanceState {
  checkedIn: boolean;
  checkInTime: string | null;
  checkOutTime: string | null;
  geoVerified?: boolean;
  distanceMeters?: number | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface GeoCheckPayload {
  distanceMeters: number;
  latitude: number;
  longitude: number;
  withinFence: boolean;
}

export interface AdminAlertInput {
  category?: NotificationRecord["category"];
  title: string;
  detail: string;
  href?: string;
  auditAction?: string;
}

export interface SystemSettingsState {
  centreName: string;
  centreLocation: string;
  centrePhone: string;
  geofenceLatitude: number;
  geofenceLongitude: number;
  geofenceRadiusMeters: number;
  requireGpsForCheckIn: boolean;
  routeAllAlertsToAdmin: boolean;
  baseRentPerFloor: number;
  acSurchargePerFloor: number;
  defaultSecurityDeposit: number;
  electricityRatePerUnit: number;
  maxUploadSizeMb: number;
  requireFreeUseAdminApproval: boolean;
  requireBookingAdminApproval: boolean;
  requireUserAdminApproval: boolean;
  requirePaymentAdminApproval: boolean;
  requireCustomerEditAdminApproval: boolean;
  requireExpenseAdminApproval: boolean;
  requireRefundAdminApproval: boolean;
  requireRepairAdminApproval: boolean;
  requireAttendanceOverrideAdminApproval: boolean;
}

interface DashboardContextType {
  role: "manager" | "admin";
  systemRole: "admin" | "manager" | "accountant" | "staff";
  hasPermission: (
    moduleName: string,
    action?: "canView" | "canCreate" | "canEdit" | "canApprove"
  ) => boolean;
  userId: string;
  userName: string;
  isHydrated: boolean;
  writeError: string | null;
  clearWriteError: () => void;
  liveAlertBanner: NotificationRecord | null;
  dismissLiveAlert: () => void;
  actionItems: ActionItem[];
  actionCount: number;
  unreadAlertCount: number;
  lastCompleted: CompletedRecord | null;
  completeAction: (id: string) => void;
  undoAction: () => void;
  clearUndoNotice: () => void;
  isMobileSidebarOpen: boolean;
  openMobileSidebar: () => void;
  closeMobileSidebar: () => void;
  toggleMobileSidebar: () => void;

  // Domain records
  bookings: BookingRecord[];
  applicants: ApplicantRecord[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  refunds: DepositRefundRecord[];
  tickets: MaintenanceTicket[];
  hallCheckMode: "Before Event" | "After Event";
  setHallCheckMode: (mode: "Before Event" | "After Event") => void;
  hallCheckItems: HallCheckItem[];
  staffAttendance: StaffAttendanceRecord[];
  staffAttendanceLogs: StaffAttendanceLogEntry[];
  myAttendance: MyAttendanceState;
  approvals: ApprovalItem[];
  notifications: NotificationRecord[];
  auditLogs: AuditLogEntry[];
  users: SystemUser[];
  sessions: UserSessionRecord[];
  currentSessionId: string | null;
  rolePermissions: RolePermissionItem[];
  systemSettings: SystemSettingsState;

  // Actions
  addBooking: (booking: Omit<BookingRecord, "id" | "receiptNo">) => Promise<BookingRecord>;
  updateBooking: (
    bookingId: string,
    updates: Partial<Omit<BookingRecord, "id" | "receiptNo">>
  ) => Promise<BookingRecord | null>;
  cancelBooking: (bookingId: string, reason?: string) => void;
  deleteBooking: (bookingId: string) => Promise<{ ok: boolean; message?: string }>;
  updateBookingStatus: (bookingId: string, status: BookingStatus) => void;
  addApplicant: (applicant: Omit<ApplicantRecord, "id">) => ApplicantRecord;
  updateApplicant: (
    applicantId: string,
    updates: Partial<Omit<ApplicantRecord, "id">>
  ) => void;
  recordPayment: (input: {
    bookingId: string;
    type: PaymentRecord["type"];
    amount: number;
    mode: PaymentMode;
    reference: string;
  }) => Promise<PaymentRecord | null>;
  addExpense: (input: Omit<ExpenseRecord, "id" | "dateLabel" | "status">) => Promise<ExpenseRecord>;
  processRefund: (refundId: string, deductionAmount?: number, note?: string) => Promise<void>;
  updateDepositRefund: (
    refundId: string,
    updates: Partial<Omit<DepositRefundRecord, "id">>
  ) => Promise<DepositRefundRecord | null>;
  sendPaymentReminders: (count: number) => void;
  addMaintenanceTicket: (
    input: Omit<MaintenanceTicket, "id" | "ticketNo" | "raisedBy" | "dateLabel" | "status"> & {
      status?: MaintenanceTicket["status"];
    }
  ) => Promise<MaintenanceTicket>;
  updateTicketStatus: (
    ticketId: string,
    status: MaintenanceTicket["status"],
    extra?: { adminNote?: string; completionNote?: string; photos?: MaintenanceTicket["photos"] }
  ) => Promise<void>;
  setHallCheckItemStatus: (itemId: string, status: "OK" | "Issue", issueCost?: number, note?: string) => void;
  saveInspectionToDepositRefund: (
    bookingReceiptNo: string,
    mode: "Before Event" | "After Event",
    itemsOverride?: HallCheckItem[]
  ) => Promise<void>;
  updateBookingMeter: (
    bookingReceiptNo: string,
    input: {
      openingUnit?: number;
      closingUnit?: number;
      electricityRatePerUnit?: number;
      electricityWaived?: boolean;
    }
  ) => Promise<{ booking: BookingRecord; unitsConsumed: number | null; electricityCharge: number }>;
  toggleMyCheckIn: (geo?: GeoCheckPayload, overrideReason?: string) => Promise<void>;
  addAdminAlert: (input: AdminAlertInput) => void;
  decideApproval: (
    approvalId: string,
    decision: "Approved" | "Rejected",
    adminNote?: string
  ) => Promise<void>;
  markAllNotificationsRead: () => void;
  toggleNotificationRead: (notificationId: string) => void;
  toggleUserActive: (userId: string) => void;
  addUser: (input: {
    name: string;
    userId: string;
    role: SystemUser["role"];
    password: string;
  }) => SystemUser;
  updateUser: (
    targetUserId: string,
    updates: Partial<Pick<SystemUser, "name" | "userId" | "role" | "password" | "active" | "approvalStatus">>
  ) => void;
  decideUserApproval: (targetUserId: string, decision: "Approved" | "Rejected") => void;
  removeUser: (targetUserId: string) => void;
  updateSystemSettings: (updates: Partial<SystemSettingsState>) => Promise<boolean>;
  resetSystemSettings: () => Promise<boolean>;
  resetTestData: () => Promise<{ ok: boolean; error?: string; totalDeleted?: number }>;
  refreshSessions: () => Promise<void>;
  pingSessionLocation: (targetId: string) => Promise<SessionLocationPingResult>;
  revokeSession: (sessionId: string) => Promise<{ ok: boolean; error?: string }>;
  revokeOtherSessions: () => Promise<{ ok: boolean; revokedCount?: number; error?: string }>;
  updateRolePermission: (
    roleName: SystemUser["role"],
    moduleName: string,
    field: "canView" | "canCreate" | "canEdit" | "canApprove",
    value: boolean
  ) => void;
}

const DashboardContext = createContext<DashboardContextType | undefined>(undefined);

interface DashboardProviderProps {
  children: ReactNode;
  initialRole?: "manager" | "admin";
  initialSystemRole?: "admin" | "manager" | "accountant" | "staff";
  initialUserId?: string;
  initialUserName?: string;
}

function getCurrentTimeLabel() {
  return getIstTimeLabel();
}

function createLocalStore<T>(storageKey: string, initialValue: T) {
  let memoryCache: T = initialValue;
  let initialized = false;
  const listeners = new Set<() => void>();

  const getSnapshot = (): T => {
    if (typeof window === "undefined") return initialValue;
    if (initialized) return memoryCache;
    initialized = true;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        memoryCache = JSON.parse(raw) as T;
      }
    } catch {
      memoryCache = initialValue;
    }
    return memoryCache;
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    const onStorage = (e: StorageEvent) => {
      if (e.key === storageKey) {
        initialized = false;
        getSnapshot();
        listeners.forEach((l) => l());
      }
    };
    if (typeof window !== "undefined") {
      window.addEventListener("storage", onStorage);
    }
    return () => {
      listeners.delete(listener);
      if (typeof window !== "undefined") {
        window.removeEventListener("storage", onStorage);
      }
    };
  };

  const set = (updater: T | ((prev: T) => T)) => {
    const current = getSnapshot();
    const next = typeof updater === "function" ? (updater as (prev: T) => T)(current) : updater;
    memoryCache = next;
    initialized = true;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
    }
    listeners.forEach((l) => l());
  };

  return {
    getSnapshot,
    getServerSnapshot: () => initialValue,
    subscribe,
    set,
  };
}

const INITIAL_MY_ATTENDANCE: MyAttendanceState = {
  checkedIn: false,
  checkInTime: null,
  checkOutTime: null,
  geoVerified: false,
  distanceMeters: null,
  latitude: null,
  longitude: null,
};

export const DEFAULT_SYSTEM_SETTINGS: SystemSettingsState = {
  centreName: "Haji Mohamed Yunus Valibhoy Community Centre",
  centreLocation: "Dhari, Gujarat, India",
  centrePhone: "",
  geofenceLatitude: CENTRE_COORDINATES.latitude,
  geofenceLongitude: CENTRE_COORDINATES.longitude,
  geofenceRadiusMeters: GEOFENCE_RADIUS_METERS,
  requireGpsForCheckIn: true,
  routeAllAlertsToAdmin: true,
  baseRentPerFloor: BASE_RENT_PER_FLOOR,
  acSurchargePerFloor: AC_SURCHARGE_PER_FLOOR,
  defaultSecurityDeposit: DEFAULT_SECURITY_DEPOSIT,
  electricityRatePerUnit: 15,
  maxUploadSizeMb: 5,
  requireFreeUseAdminApproval: true,
  requireBookingAdminApproval: true,
  requireUserAdminApproval: true,
  requirePaymentAdminApproval: true,
  requireCustomerEditAdminApproval: true,
  requireExpenseAdminApproval: true,
  requireRefundAdminApproval: true,
  requireRepairAdminApproval: true,
  requireAttendanceOverrideAdminApproval: true,
};

const notificationsStore = createLocalStore<NotificationRecord[]>(
  "valibhoy_admin_notifications_v1",
  []
);
const auditLogsStore = createLocalStore<AuditLogEntry[]>(
  "valibhoy_audit_logs_v1",
  []
);
const myAttendanceStore = createLocalStore<MyAttendanceState>(
  "valibhoy_my_attendance_v1",
  INITIAL_MY_ATTENDANCE
);
const usersStore = createLocalStore<SystemUser[]>(
  "valibhoy_system_users_v1",
  []
);
const settingsStore = createLocalStore<SystemSettingsState>(
  "valibhoy_system_settings_v1",
  DEFAULT_SYSTEM_SETTINGS
);
const rolePermissionsStore = createLocalStore<RolePermissionItem[]>(
  "valibhoy_role_permissions_v1",
  INITIAL_ROLE_PERMISSIONS
);

export function DashboardProvider({
  children,
  initialRole = "manager",
  initialSystemRole,
  initialUserId = "manager",
  initialUserName,
}: DashboardProviderProps) {
  const [role] = useState<"manager" | "admin">(initialRole);
  const [systemRole] = useState<"admin" | "manager" | "accountant" | "staff">(
    initialSystemRole || initialRole
  );
  const [userId] = useState<string>(initialUserId);
  const [userName, setUserName] = useState<string>(
    initialUserName?.trim() ||
      (initialSystemRole === "admin" || initialRole === "admin" ? "Admin" : "Manager")
  );
  const [isHydrated, setIsHydrated] = useState(false);
  const [writeError, setWriteError] = useState<string | null>(null);
  const clearWriteError = useCallback(() => setWriteError(null), []);
  const [liveAlertBanner, setLiveAlertBanner] = useState<NotificationRecord | null>(null);
  const dismissLiveAlert = useCallback(() => setLiveAlertBanner(null), []);
  const seenNotifIdsRef = useRef<Set<string> | null>(null);
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [lastCompleted, setLastCompleted] = useState<CompletedRecord | null>(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [applicants, setApplicants] = useState<ApplicantRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [refunds, setRefunds] = useState<DepositRefundRecord[]>([]);
  const [tickets, setTickets] = useState<MaintenanceTicket[]>([]);
  const [hallCheckMode, setHallCheckMode] = useState<"Before Event" | "After Event">("After Event");
  const [hallCheckItems, setHallCheckItems] = useState<HallCheckItem[]>(INITIAL_HALL_CHECK_ITEMS);
  const [staffAttendance, setStaffAttendance] = useState<StaffAttendanceRecord[]>([]);
  const [staffAttendanceLogs, setStaffAttendanceLogs] = useState<StaffAttendanceLogEntry[]>([]);
  const [sessions, setSessions] = useState<UserSessionRecord[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const revokingRedirectRef = useRef(false);
  const myAttendance = useSyncExternalStore(
    myAttendanceStore.subscribe,
    myAttendanceStore.getSnapshot,
    myAttendanceStore.getServerSnapshot
  );
  const [approvals, setApprovals] = useState<ApprovalItem[]>([]);
  const notifications = useSyncExternalStore(
    notificationsStore.subscribe,
    notificationsStore.getSnapshot,
    notificationsStore.getServerSnapshot
  );
  const auditLogs = useSyncExternalStore(
    auditLogsStore.subscribe,
    auditLogsStore.getSnapshot,
    auditLogsStore.getServerSnapshot
  );
  const users = useSyncExternalStore(
    usersStore.subscribe,
    usersStore.getSnapshot,
    usersStore.getServerSnapshot
  );
  const rolePermissions = useSyncExternalStore(
    rolePermissionsStore.subscribe,
    rolePermissionsStore.getSnapshot,
    rolePermissionsStore.getServerSnapshot
  );

  const hasPermission = useCallback(
    (
      moduleName: string,
      action: "canView" | "canCreate" | "canEdit" | "canApprove" = "canView"
    ): boolean => {
      if (systemRole === "admin") return true;
      const roleTitle =
        systemRole === "accountant"
          ? "Accountant"
          : systemRole === "staff"
            ? "Staff"
            : "Manager";
      const match = rolePermissions.find(
        (p) => p.role === roleTitle && p.module === moduleName
      );
      if (!match) return false;
      return Boolean(match[action]);
    },
    [systemRole, rolePermissions]
  );
  const systemSettings = useSyncExternalStore(
    settingsStore.subscribe,
    settingsStore.getSnapshot,
    settingsStore.getServerSnapshot
  );

  // Module 1 & 2: Hydrate state from backend MariaDB via /api/bootstrap when BACKEND_API_URL is active
  const refreshBootstrap = useCallback(async () => {
    try {
      const res = await fetch("/api/bootstrap", { cache: "no-store" });
      if (res.status === 401) {
        if (!revokingRedirectRef.current) {
          revokingRedirectRef.current = true;
          await fetch("/api/auth/logout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reason: "session_revoked" }),
          }).catch(() => {});
          window.location.href = "/login?reason=session_revoked";
        }
        return;
      }
      if (!res.ok) return;
      const payload = await res.json();
      if (!payload?.data) return;
      const d = payload.data;
      if (Array.isArray(d.bookings)) setBookings(d.bookings);
      if (Array.isArray(d.applicants)) setApplicants(d.applicants);
      if (Array.isArray(d.payments)) setPayments(d.payments);
      if (Array.isArray(d.expenses)) setExpenses(d.expenses);
      if (Array.isArray(d.depositRefunds)) setRefunds(d.depositRefunds);
      if (Array.isArray(d.maintenanceTickets)) setTickets(d.maintenanceTickets);
      if (Array.isArray(d.hallCheckItems) && d.hallCheckItems.length > 0) {
        setHallCheckItems(d.hallCheckItems);
      }
      if (Array.isArray(d.staffAttendance)) {
        setStaffAttendance(d.staffAttendance);
      }
      if (Array.isArray(d.staffAttendanceLogs)) {
        setStaffAttendanceLogs(d.staffAttendanceLogs);
        // Keep myAttendanceStore synced with backend logs for today (first check-in & latest check-out)
        const todayKey = getTodayISO();
        const myLogsToday = sortAttendancePunchesNewestFirst(
          (d.staffAttendanceLogs as StaffAttendanceLogEntry[]).filter(
            (l) =>
              l.dateISO === todayKey &&
              ((l.userId && l.userId.toLowerCase() === userId.toLowerCase()) ||
                l.staffId === `st-${userId}` ||
                l.staffId === userId)
          )
        );
        if (myLogsToday.length > 0) {
          const openToday = myLogsToday.find((l) => l.checkOutTime === "—");
          const latestToday = myLogsToday[0];
          const earliestToday = myLogsToday[myLogsToday.length - 1];
          const activeLog = openToday || latestToday;
          myAttendanceStore.set({
            checkedIn: Boolean(openToday),
            checkInTime: earliestToday.checkInTime,
            checkOutTime: openToday ? null : latestToday.checkOutTime,
            geoVerified: activeLog.geoVerified,
            distanceMeters: activeLog.distanceMeters ?? null,
            latitude: activeLog.latitude ?? null,
            longitude: activeLog.longitude ?? null,
          });
        } else {
          myAttendanceStore.set(INITIAL_MY_ATTENDANCE);
        }
      }
      if (Array.isArray(d.approvals)) setApprovals(d.approvals);
      if (Array.isArray(d.actionItems)) setActionItems(d.actionItems);
      if (Array.isArray(d.notifications)) {
        const incoming = d.notifications as NotificationRecord[];
        notificationsStore.set(incoming);
        if (seenNotifIdsRef.current === null) {
          seenNotifIdsRef.current = new Set(incoming.map((n) => n.id));
        } else {
          const newlyArrived = incoming.find(
            (n) => n.unread && !seenNotifIdsRef.current!.has(n.id)
          );
          for (const n of incoming) {
            seenNotifIdsRef.current.add(n.id);
          }
          if (newlyArrived) {
            setLiveAlertBanner(newlyArrived);
          }
        }
      }
      if (Array.isArray(d.auditLogs)) auditLogsStore.set(d.auditLogs);
      if (d.systemSettings) settingsStore.set((prev) => ({ ...prev, ...d.systemSettings }));
      if (Array.isArray(d.rolePermissions) && d.rolePermissions.length > 0) {
        rolePermissionsStore.set(d.rolePermissions);
      }
      if (role === "admin" && Array.isArray(d.users)) {
        usersStore.set(d.users);
        const me = (d.users as SystemUser[]).find(
          (u) => u.userId.toLowerCase() === userId.toLowerCase()
        );
        if (me?.name) {
          setUserName(me.name);
        }
      }
      if (role === "admin" && Array.isArray(d.sessions)) {
        setSessions(d.sessions);
        if (typeof d.currentSessionId === "string" || d.currentSessionId === null) {
          setCurrentSessionId(d.currentSessionId);
        }
      }
    } catch {
      // Fall back to local mock state when backend is unavailable
    } finally {
      setIsHydrated(true);
    }
  }, [role, userId]);

  // Keep active session telemetry (Device ID, Browser, IP, granted GPS, last_seen_at) up to date
  useEffect(() => {
    let lastPingSentAt = 0;
    let lastOutFlag: boolean | null = null;
    let latestGuardCoords: {
      latitude: number;
      longitude: number;
      outOfPremises: boolean;
      outSinceMs: number | null;
      ts: number;
    } | null = null;

    const pingSession = async (
      override?: {
        latitude?: number | null;
        longitude?: number | null;
        outOfPremises?: boolean;
        outSinceMs?: number | null;
        force?: boolean;
      }
    ) => {
      if (
        !override?.force &&
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return;
      }
      lastPingSentAt = Date.now();
      try {
        const deviceId = getOrCreateDeviceId();
        const deviceLabel = getBrowserDeviceLabel();
        const freshGuardCoords =
          latestGuardCoords && Date.now() - latestGuardCoords.ts < 45000
            ? latestGuardCoords
            : null;
        let coords: { latitude: number; longitude: number } | null =
          override?.latitude != null && override?.longitude != null
            ? { latitude: override.latitude, longitude: override.longitude }
            : freshGuardCoords
              ? { latitude: freshGuardCoords.latitude, longitude: freshGuardCoords.longitude }
              : null;
        if (!coords) {
          coords = await tryGetGrantedCoordinates(Boolean(override?.force));
        }

        let storedOutSince: number | null =
          override?.outSinceMs ?? freshGuardCoords?.outSinceMs ?? null;
        if (!storedOutSince) {
          try {
            const rawOut = window.localStorage.getItem(getGeofenceOutStorageKey(userId));
            const parsedOut = rawOut ? Number(rawOut) : NaN;
            if (Number.isFinite(parsedOut) && parsedOut > 0) storedOutSince = parsedOut;
          } catch {
            // Ignore storage error
          }
        }
        const outOfPremisesFlag =
          override?.outOfPremises ?? freshGuardCoords?.outOfPremises ?? Boolean(storedOutSince);
        lastOutFlag = outOfPremisesFlag;

        const res = await fetch("/api/auth/ping-session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            deviceId,
            deviceLabel,
            ...(outOfPremisesFlag ? { outOfPremises: true } : {}),
            ...(storedOutSince ? { outSinceMs: storedOutSince } : {}),
            ...(coords ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
          }),
        });
        if (res.status === 401 && !revokingRedirectRef.current) {
          revokingRedirectRef.current = true;
          const errPayload = await res.json().catch(() => null);
          const isGeoTimeout = errPayload?.code === "GEOFENCE_TIMEOUT";
          if (isGeoTimeout) {
            clearGeofenceOutState(userId);
          }
          await fetch("/api/auth/logout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              reason: isGeoTimeout ? "geofence_timeout" : "session_revoked",
            }),
          }).catch(() => {});
          window.location.href = isGeoTimeout
            ? "/login?reason=geofence_timeout"
            : "/login?reason=session_revoked";
          return;
        }
        if (res.ok) {
          const payload = await res.json().catch(() => null);
          if (payload?.pingRequested && !coords && !override?.force) {
            window.dispatchEvent(new CustomEvent("valibhoy:request-geofence-check"));
            void pingSession({ force: true });
          }
        }
      } catch {
        // Non-blocking heartbeat
      }
    };

    const handleGuardCoords = (event: Event) => {
      const detail = (event as CustomEvent<{
        latitude?: number | null;
        longitude?: number | null;
        outOfPremises?: boolean;
        outSinceMs?: number | null;
      }>)?.detail;
      if (!detail) return;
      if (detail.latitude != null && detail.longitude != null) {
        latestGuardCoords = {
          latitude: detail.latitude,
          longitude: detail.longitude,
          outOfPremises: Boolean(detail.outOfPremises),
          outSinceMs: detail.outSinceMs ?? null,
          ts: Date.now(),
        };
      }
      const nextOut = Boolean(detail.outOfPremises);
      const flippedState = lastOutFlag !== null && lastOutFlag !== nextOut;
      if (flippedState || Date.now() - lastPingSentAt >= 20000) {
        void pingSession({
          latitude: detail.latitude,
          longitude: detail.longitude,
          outOfPremises: nextOut,
          outSinceMs: detail.outSinceMs ?? null,
          force: flippedState,
        });
      }
    };

    const handleSwMessage = (event: MessageEvent) => {
      if (event?.data?.type === "PING_LOCATION_REQUESTED") {
        window.dispatchEvent(new CustomEvent("valibhoy:request-geofence-check"));
        void pingSession({ force: true });
      }
    };

    const handleVisible = () => {
      if (document.visibilityState === "visible") {
        void pingSession();
      }
    };

    const initial = window.setTimeout(() => void pingSession(), 600);
    const heartbeat = window.setInterval(() => void pingSession(), 25000);
    window.addEventListener("valibhoy:geofence-coords", handleGuardCoords);
    document.addEventListener("visibilitychange", handleVisible);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", handleSwMessage);
    }
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(heartbeat);
      window.removeEventListener("valibhoy:geofence-coords", handleGuardCoords);
      document.removeEventListener("visibilitychange", handleVisible);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", handleSwMessage);
      }
    };
  }, [userId]);

  useEffect(() => {
    const triggerRefresh = () => {
      void refreshBootstrap();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        triggerRefresh();
      }
    };

    const timer = window.setTimeout(triggerRefresh, 0);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        triggerRefresh();
      }
    }, 12000);
    window.addEventListener("focus", triggerRefresh);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
      window.removeEventListener("focus", triggerRefresh);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [refreshBootstrap]);

  const unreadAlertCount = notifications.filter((n) => n.unread).length;

  const appendLog = useCallback(
    (module: AuditLogEntry["module"], action: string, detail: string) => {
      const actor = role === "admin" ? "Admin" : "Manager";
      auditLogsStore.set((prev) => [
        {
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timeLabel: `Today · ${getCurrentTimeLabel()}`,
          userLabel: actor,
          module,
          action,
          detail,
        },
        ...prev,
      ]);
    },
    [role]
  );

  const addAdminAlert = useCallback(
    ({
      category = "Attendance",
      title,
      detail,
      href = "/attendance",
      auditAction,
    }: AdminAlertInput) => {
      const nowLabel = getCurrentTimeLabel();
      notificationsStore.set((prev) => [
        {
          id: `not-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          category,
          title,
          detail,
          timeLabel: `Today · ${nowLabel}`,
          unread: true,
          href,
          audience: "admin",
        },
        ...prev,
      ]);
      if (auditAction) {
        appendLog(category === "Attendance" ? "Attendance" : "Booking", auditAction, detail);
      }
    },
    [appendLog]
  );

  const completeAction = useCallback((id: string) => {
    setActionItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (!target) return prev;
      setLastCompleted({
        item: target,
        message: target.successMessage,
      });
      return prev.filter((item) => item.id !== id);
    });
  }, []);

  const undoAction = useCallback(() => {
    if (!lastCompleted) return;
    setActionItems((prev) => [lastCompleted.item, ...prev]);
    setLastCompleted(null);
  }, [lastCompleted]);

  const clearUndoNotice = useCallback(() => {
    setLastCompleted(null);
  }, []);

  const openMobileSidebar = useCallback(() => setIsMobileSidebarOpen(true), []);
  const closeMobileSidebar = useCallback(() => setIsMobileSidebarOpen(false), []);
  const toggleMobileSidebar = useCallback(() => setIsMobileSidebarOpen((p) => !p), []);

  const addBooking = useCallback(
    async (input: Omit<BookingRecord, "id" | "receiptNo">): Promise<BookingRecord> => {
      const maxNo = bookings.reduce((max, b) => {
        const parsed = parseInt(b.receiptNo, 10);
        return Number.isFinite(parsed) && parsed > max ? parsed : max;
      }, 1055);
      const nextNo = String(maxNo + 1);
      const isAdmin = role === "admin";
      const actor = isAdmin ? "Admin" : "Manager";
      const requiresApproval =
        !isAdmin &&
        (systemSettings.requireBookingAdminApproval ||
          (input.isFreeUse && systemSettings.requireFreeUseAdminApproval));

      const enforcedStatus: BookingStatus = requiresApproval
        ? "Awaiting approval"
        : isAdmin
        ? input.status
        : input.status === "Confirmed"
        ? "Pending"
        : input.status;

      const localFallback: BookingRecord = {
        ...input,
        status: enforcedStatus,
        id: `bk-${nextNo}`,
        receiptNo: nextNo,
        createdAtLabel: `Just now`,
        createdBy: actor,
        depositStatus: input.isFreeUse || input.deposit <= 0 ? "N/A" : "Held",
      };

      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, receiptNo: nextNo, status: enforcedStatus }),
      });
      const payload = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(payload?.message || "Could not save booking.");
      }

      if (payload?.booking) {
        const serverBooking: BookingRecord = payload.booking;
        setBookings((prev) => [serverBooking, ...prev]);
        void refreshBootstrap();
        return serverBooking;
      }

      // Offline / non-backend mock fallback
      setBookings((prev) => [localFallback, ...prev]);
      if (input.paid > 0) {
        const payRec: PaymentRecord = {
          id: `pay-${Date.now()}`,
          receiptNo: `REC-2026-${nextNo}`,
          bookingId: localFallback.id,
          bookingReceiptNo: localFallback.receiptNo,
          applicantName: localFallback.applicantName,
          eventTitle: `${localFallback.eventTitle} (${localFallback.dateLabel})`,
          type: "Advance",
          amount: input.paid,
          mode: input.paymentMode || "Cash",
          reference: `ADV-${nextNo}`,
          dateLabel: localFallback.dateLabel,
        };
        setPayments((prev) => [payRec, ...prev]);
      }

      if (requiresApproval) {
        const totalCharges = Number(input.rent || 0) + Number(input.deposit || 0);
        setApprovals((prev) => [
          {
            id: `apr-${Date.now()}`,
            type: input.isFreeUse ? "Free Hall Use" : "Booking",
            title: `${input.isFreeUse ? "Free Hall Request" : "New Booking"} — ${localFallback.eventTitle}`,
            detail: `${localFallback.applicantName} (${localFallback.hall}) on ${localFallback.dateLabel} · ${localFallback.timing}`,
            amountLabel: input.isFreeUse ? "₹0 (Free Use)" : `₹${totalCharges.toLocaleString("en-IN")}`,
            requester: actor,
            referenceNo: nextNo,
            status: "Pending",
          },
          ...prev,
        ]);
      }

      appendLog(
        "Booking",
        `Created booking #${nextNo}`,
        `${localFallback.eventTitle} for ${localFallback.applicantName} on ${localFallback.dateLabel}${requiresApproval ? " (Awaiting Admin approval)" : ""}`
      );
      return localFallback;
    },
    [bookings, role, systemSettings.requireBookingAdminApproval, systemSettings.requireFreeUseAdminApproval, appendLog, refreshBootstrap]
  );

  const updateBooking = useCallback(
    async (
      bookingId: string,
      updates: Partial<Omit<BookingRecord, "id" | "receiptNo">>
    ): Promise<BookingRecord | null> => {
      const sanitizedUpdates = { ...updates };
      const existing = bookings.find((b) => b.id === bookingId || b.receiptNo === bookingId);
      if (sanitizedUpdates.status === "Confirmed" && role !== "admin" && existing?.status !== "Confirmed") {
        sanitizedUpdates.status = existing?.status || "Awaiting approval";
      }

      const res = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sanitizedUpdates),
      });
      const payload = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(payload?.message || "Could not update booking.");
      }

      if (payload?.booking) {
        const serverBooking: BookingRecord = payload.booking;
        setBookings((prev) =>
          prev.map((b) => (b.id === serverBooking.id || b.receiptNo === serverBooking.receiptNo ? serverBooking : b))
        );
        void refreshBootstrap();
        return serverBooking;
      }

      let updatedRecord: BookingRecord | null = null;
      setBookings((prev) =>
        prev.map((b) => {
          if (b.id !== bookingId && b.receiptNo !== bookingId) return b;
          updatedRecord = { ...b, ...sanitizedUpdates, status: sanitizedUpdates.status ?? b.status };
          return updatedRecord;
        })
      );
      appendLog(
        "Booking",
        `Edited booking #${bookingId.replace(/^bk-/, "")}`,
        updates.eventTitle
          ? `${updates.eventTitle} · ${updates.dateLabel || ""}`.trim()
          : `Updated details for booking ${bookingId}`
      );
      return updatedRecord;
    },
    [bookings, role, appendLog, refreshBootstrap]
  );

  const cancelBooking = useCallback(
    (bookingId: string, reason?: string) => {
      setWriteError(null);
      const trimmedReason = reason?.trim() || "Cancelled by staff";
      const prevBookings = bookings;
      if (role === "admin") {
        setBookings((prev) =>
          prev.map((b) =>
            b.id === bookingId || b.receiptNo === bookingId
              ? {
                ...b,
                status: "Cancelled",
                cancellationReason: trimmedReason,
                depositStatus: b.paid > 0 ? "Refunded" : b.depositStatus,
              }
              : b
          )
        );
        appendLog(
          "Booking",
          `Cancelled booking #${bookingId.replace(/^bk-/, "")}`,
          reason?.trim() || "Booking cancelled"
        );
      } else {
        appendLog(
          "Booking",
          `Requested cancellation for #${bookingId.replace(/^bk-/, "")}`,
          trimmedReason
        );
      }

      fetch(`/api/bookings/${encodeURIComponent(bookingId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Cancelled", cancellationReason: trimmedReason }),
      })
        .then(async (res) => {
          if (res.ok) {
            void refreshBootstrap();
            return;
          }
          const payload = await res.json().catch(() => null);
          setBookings(prevBookings);
          setWriteError(payload?.message || `Could not cancel booking (HTTP ${res.status}).`);
        })
        .catch(() => {
          setBookings(prevBookings);
          setWriteError("Network error cancelling booking. Changes were reverted.");
        });
    },
    [bookings, role, appendLog, refreshBootstrap]
  );

  const deleteBooking = useCallback(
    async (bookingId: string): Promise<{ ok: boolean; message?: string }> => {
      if (role !== "admin") {
        const msg = "Only Admin can permanently delete booking entries.";
        setWriteError(msg);
        return { ok: false, message: msg };
      }
      setWriteError(null);
      const target = bookings.find(
        (b) => b.id === bookingId || b.receiptNo === bookingId
      );
      const lookupId = target?.id || bookingId;

      try {
        const res = await fetch(`/api/bookings/${encodeURIComponent(lookupId)}`, {
          method: "DELETE",
        });
        const payload = await res.json().catch(() => null);
        if (!res.ok) {
          const msg =
            payload?.message || `Could not delete booking permanently (HTTP ${res.status}).`;
          setWriteError(msg);
          return { ok: false, message: msg };
        }

        const deletedId = payload?.deletedId || target?.id;
        const deletedReceipt = payload?.deletedReceiptNo || target?.receiptNo;

        setBookings((prev) =>
          prev.filter((b) => b.id !== deletedId && b.receiptNo !== deletedReceipt)
        );
        if (deletedId || deletedReceipt) {
          setPayments((prev) =>
            prev.filter(
              (p) => p.bookingId !== deletedId && p.bookingReceiptNo !== deletedReceipt
            )
          );
        }
        if (deletedReceipt) {
          setRefunds((prev) =>
            prev.filter((r) => r.bookingReceiptNo !== deletedReceipt)
          );
          setApprovals((prev) =>
            prev.filter((a) => a.referenceNo !== deletedReceipt)
          );
        }

        await refreshBootstrap();
        return { ok: true, message: payload?.message };
      } catch {
        const msg = "Network error while permanently deleting booking.";
        setWriteError(msg);
        return { ok: false, message: msg };
      }
    },
    [bookings, role, refreshBootstrap]
  );

  const updateBookingStatus = useCallback(
    (bookingId: string, status: BookingStatus) => {
      if (status === "Confirmed" && role !== "admin") {
        setWriteError("Only Admin can confirm bookings.");
        return;
      }
      setWriteError(null);
      const prevBookings = bookings;
      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId || b.receiptNo === bookingId ? { ...b, status } : b))
      );
      appendLog("Booking", `Updated booking status to ${status}`, `Booking ${bookingId}`);

      fetch(`/api/bookings/${encodeURIComponent(bookingId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      })
        .then(async (res) => {
          if (res.ok) {
            void refreshBootstrap();
            return;
          }
          const payload = await res.json().catch(() => null);
          setBookings(prevBookings);
          setWriteError(payload?.message || `Could not update booking status (HTTP ${res.status}).`);
        })
        .catch(() => {
          setBookings(prevBookings);
          setWriteError("Network error updating booking status. Changes were reverted.");
        });
    },
    [bookings, role, appendLog, refreshBootstrap]
  );

  const addApplicant = useCallback(
    (input: Omit<ApplicantRecord, "id">) => {
      setWriteError(null);
      const nextNum = 115 + applicants.length;
      const created: ApplicantRecord = {
        ...input,
        id: `app-${Date.now()}`,
        customerCode: input.customerCode || `CU-0${nextNum}`,
        memberSince: input.memberSince || new Date().toLocaleDateString("en-IN", { month: "short", year: "numeric" }),
        preferences: input.preferences || [],
      };
      setApplicants((prev) => [created, ...prev]);
      appendLog("Booking", `Added customer ${created.name}`, created.phone);

      fetch("/api/applicants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      })
        .then(async (res) => {
          const payload = await res.json().catch(() => null);
          if (res.ok) {
            if (payload?.applicant) {
              setApplicants((prev) =>
                prev.map((a) => (a.id === created.id ? payload.applicant : a))
              );
            }
            return;
          }
          setApplicants((prev) => prev.filter((a) => a.id !== created.id));
          setWriteError(payload?.message || `Could not add customer (HTTP ${res.status}).`);
        })
        .catch(() => {
          setApplicants((prev) => prev.filter((a) => a.id !== created.id));
          setWriteError("Network error adding customer. Changes were reverted.");
        });

      return created;
    },
    [applicants.length, appendLog]
  );

  const updateApplicant = useCallback(
    (applicantId: string, updates: Partial<Omit<ApplicantRecord, "id">>) => {
      setWriteError(null);
      const prevApplicants = applicants;
      const requiresEditApproval =
        role !== "admin" && systemSettings.requireCustomerEditAdminApproval;
      if (!requiresEditApproval) {
        setApplicants((prev) =>
          prev.map((a) => (a.id === applicantId ? { ...a, ...updates } : a))
        );
      }
      appendLog(
        "Booking",
        requiresEditApproval ? "Requested customer edit (Admin approval)" : "Updated customer profile",
        applicantId
      );

      fetch(`/api/applicants/${encodeURIComponent(applicantId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      })
        .then(async (res) => {
          if (res.ok) {
            void refreshBootstrap();
            return;
          }
          const payload = await res.json().catch(() => null);
          setApplicants(prevApplicants);
          setWriteError(payload?.message || `Could not update customer (HTTP ${res.status}).`);
        })
        .catch(() => {
          setApplicants(prevApplicants);
          setWriteError("Network error updating customer. Changes were reverted.");
        });
    },
    [applicants, role, systemSettings.requireCustomerEditAdminApproval, appendLog, refreshBootstrap]
  );

  const recordPayment = useCallback(
    async (input: {
      bookingId: string;
      type: PaymentRecord["type"];
      amount: number;
      mode: PaymentMode;
      reference: string;
    }): Promise<PaymentRecord | null> => {
      const target = bookings.find((b) => b.id === input.bookingId || b.receiptNo === input.bookingId);
      if (!target || input.amount <= 0) {
        throw new Error("Please select a valid booking and enter a positive payment amount.");
      }

      const dateLabel = new Date().toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
      const reference = input.reference || `${input.mode.toUpperCase()}-${target.receiptNo}`;

      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: target.id,
          type: input.type,
          amount: input.amount,
          mode: input.mode,
          reference,
          dateLabel,
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(payload?.message || `Could not record payment (HTTP ${res.status}).`);
      }

      if (payload?.payment) {
        const serverPay: PaymentRecord = payload.payment;
        setPayments((prev) => [serverPay, ...prev]);
        if (!payload.pendingApproval) {
          setBookings((prev) =>
            prev.map((b) =>
              b.id === target.id || b.receiptNo === target.receiptNo
                ? { ...b, paid: b.paid + serverPay.amount }
                : b
            )
          );
        }
        void refreshBootstrap();
        return serverPay;
      }

      // Offline demo fallback (only when BACKEND_API_URL is not configured)
      const nextReceiptNo = `REC-${new Date().getFullYear()}-${1060 + payments.length}`;
      const newPay: PaymentRecord = {
        id: `pay-${Date.now()}`,
        receiptNo: nextReceiptNo,
        bookingId: target.id,
        bookingReceiptNo: target.receiptNo,
        applicantName: target.applicantName,
        eventTitle: `${target.eventTitle} (${target.dateLabel})`,
        type: input.type,
        amount: input.amount,
        mode: input.mode,
        reference,
        dateLabel,
      };
      setPayments((prev) => [newPay, ...prev]);
      setBookings((prev) =>
        prev.map((b) =>
          b.id === target.id || b.receiptNo === target.receiptNo
            ? { ...b, paid: b.paid + input.amount }
            : b
        )
      );
      appendLog(
        "Payment",
        `Collected ₹${input.amount.toLocaleString("en-IN")} (${input.mode})`,
        `Receipt ${nextReceiptNo} for ${target.applicantName}`
      );
      return newPay;
    },
    [bookings, payments.length, appendLog, refreshBootstrap]
  );

  const addExpense = useCallback(
    async (input: Omit<ExpenseRecord, "id" | "dateLabel" | "status">): Promise<ExpenseRecord> => {
      const dateLabel = new Date().toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });

      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: input.title,
          category: input.category,
          amount: input.amount,
          paidTo: input.paidTo,
          dateLabel,
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(payload?.message || `Could not save expense (HTTP ${res.status}).`);
      }

      if (payload?.expense) {
        const serverExpense: ExpenseRecord = payload.expense;
        setExpenses((prev) => [serverExpense, ...prev]);
        void refreshBootstrap();
        return serverExpense;
      }

      const created: ExpenseRecord = {
        ...input,
        id: `exp-${Date.now()}`,
        dateLabel,
        status: role === "admin" ? "Approved" : "Pending",
      };
      setExpenses((prev) => [created, ...prev]);
      appendLog("Payment", `Added expense ₹${created.amount.toLocaleString("en-IN")}`, created.title);
      return created;
    },
    [role, appendLog, refreshBootstrap]
  );

  const processRefund = useCallback(
    async (refundId: string, deductionAmount = 0, note = ""): Promise<void> => {
      const nextStatus = role === "admin" ? "Refunded" : "Sent for Approval";
      const res = await fetch(`/api/deposit-refunds/${encodeURIComponent(refundId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deductionAmount,
          deductionNote: note,
          status: nextStatus,
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(payload?.message || `Could not update deposit refund (HTTP ${res.status}).`);
      }

      if (payload?.depositRefund) {
        const serverRefund: DepositRefundRecord = payload.depositRefund;
        setRefunds((prev) =>
          prev.map((r) =>
            r.id === serverRefund.id || r.bookingReceiptNo === serverRefund.bookingReceiptNo
              ? serverRefund
              : r
          )
        );
        void refreshBootstrap();
        return;
      }

      setRefunds((prev) =>
        prev.map((r) =>
          r.id === refundId || r.bookingReceiptNo === refundId
            ? {
                ...r,
                deductionAmount,
                deductionNote: note || r.deductionNote,
                status: nextStatus,
              }
            : r
        )
      );
      appendLog(
        "Approval",
        role === "admin" ? "Refunded security deposit" : "Sent deposit refund for approval",
        `Refund ID ${refundId}`
      );
    },
    [role, appendLog, refreshBootstrap]
  );

  const updateDepositRefund = useCallback(
    async (
      refundId: string,
      updates: Partial<Omit<DepositRefundRecord, "id">>
    ): Promise<DepositRefundRecord | null> => {
      const res = await fetch(`/api/deposit-refunds/${encodeURIComponent(refundId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(payload?.message || `Could not update deposit refund (HTTP ${res.status}).`);
      }

      if (payload?.depositRefund) {
        const serverRefund: DepositRefundRecord = payload.depositRefund;
        setRefunds((prev) =>
          prev.map((r) =>
            r.id === serverRefund.id || r.bookingReceiptNo === serverRefund.bookingReceiptNo
              ? serverRefund
              : r
          )
        );
        void refreshBootstrap();
        return serverRefund;
      }

      setRefunds((prev) =>
        prev.map((r) => (r.id === refundId || r.bookingReceiptNo === refundId ? { ...r, ...updates } : r))
      );
      if (updates.status) {
        appendLog(
          "Approval",
          `Deposit refund ${updates.status.toLowerCase()}`,
          `Refund ID ${refundId}`
        );
      }
      return null;
    },
    [appendLog, refreshBootstrap]
  );

  const sendPaymentReminders = useCallback(
    (count: number) => {
      appendLog(
        "Payment",
        `Sent in-app overdue reminders (${count})`,
        "Pending balance alerts logged (WhatsApp/SMS in Phase 2)"
      );
    },
    [appendLog]
  );

  const addMaintenanceTicket = useCallback(
    async (
      input: Omit<MaintenanceTicket, "id" | "ticketNo" | "raisedBy" | "dateLabel" | "status"> & {
        status?: MaintenanceTicket["status"];
      }
    ): Promise<MaintenanceTicket> => {
      const ticketStatus: MaintenanceTicket["status"] = input.status || "Pending";

      const res = await fetch("/api/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...input,
          status: ticketStatus,
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(payload?.message || `Could not save maintenance request (HTTP ${res.status}).`);
      }

      if (payload?.ticket) {
        const serverTicket: MaintenanceTicket = payload.ticket;
        setTickets((prev) => [serverTicket, ...prev]);
        void refreshBootstrap();
        return serverTicket;
      }

      // Offline demo fallback (only when BACKEND_API_URL is not configured)
      const maxNo = tickets.reduce((max, t) => {
        const num = parseInt(t.ticketNo.split("-").pop() || "0", 10);
        return Number.isFinite(num) && num > max ? num : max;
      }, 114);
      const nextNo = `MC-${new Date().getFullYear()}-${String(maxNo + 1).padStart(4, "0")}`;
      const actor = role === "admin" ? "Admin" : "Manager";
      const dateLabel = new Date().toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
      const created: MaintenanceTicket = {
        ...input,
        id: `mnt-${Date.now()}`,
        ticketNo: nextNo,
        raisedBy: actor,
        dateLabel,
        status: ticketStatus,
      };
      setTickets((prev) => [created, ...prev]);
      appendLog(
        "Maintenance",
        ticketStatus === "Draft" ? `Saved draft ${nextNo}` : `Raised ticket ${nextNo}`,
        created.title
      );
      return created;
    },
    [tickets, role, appendLog, refreshBootstrap]
  );

  const updateTicketStatus = useCallback(
    async (
      ticketId: string,
      status: MaintenanceTicket["status"],
      extra?: { adminNote?: string; completionNote?: string; photos?: MaintenanceTicket["photos"] }
    ): Promise<void> => {
      const res = await fetch(`/api/tickets/${encodeURIComponent(ticketId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          ...(extra?.adminNote ? { adminNote: extra.adminNote } : {}),
          ...(extra?.completionNote ? { completionNote: extra.completionNote } : {}),
          ...(Array.isArray(extra?.photos) ? { photos: extra.photos } : {}),
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(payload?.message || `Could not update ticket status (HTTP ${res.status}).`);
      }

      if (payload?.ticket) {
        const serverTicket: MaintenanceTicket = payload.ticket;
        setTickets((prev) =>
          prev.map((t) => (t.id === serverTicket.id || t.ticketNo === serverTicket.ticketNo ? serverTicket : t))
        );
        void refreshBootstrap();
        return;
      }

      setTickets((prev) => prev.map((t) => (t.id === ticketId ? { ...t, status } : t)));
      appendLog("Maintenance", `Updated repair ticket to ${status}`, ticketId);
    },
    [appendLog, refreshBootstrap]
  );

  const setHallCheckItemStatus = useCallback(
    (itemId: string, status: "OK" | "Issue", issueCost = 0, note = "") => {
      const normalizedCost = status === "OK" ? 0 : Math.max(0, issueCost);
      const normalizedNote = status === "OK" ? "" : note;
      setHallCheckItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? {
              ...item,
              status,
              issueCost: normalizedCost,
              note: normalizedNote,
            }
            : item
        )
      );
    },
    []
  );

  const saveInspectionToDepositRefund = useCallback(
    async (
      bookingReceiptNo: string,
      mode: "Before Event" | "After Event",
      itemsOverride?: HallCheckItem[]
    ): Promise<void> => {
      const itemsToSave = itemsOverride || hallCheckItems;

      const res = await fetch("/api/hall-checks/save-to-refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingReceiptNo,
          mode,
          items: itemsToSave,
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(payload?.message || `Could not save inspection (HTTP ${res.status}).`);
      }

      if (payload?.booking) {
        const serverBooking: BookingRecord = payload.booking;
        setBookings((prev) =>
          prev.map((b) =>
            b.id === serverBooking.id || b.receiptNo === serverBooking.receiptNo ? serverBooking : b
          )
        );
      }

      if (payload?.depositRefund) {
        const serverRefund: DepositRefundRecord = payload.depositRefund;
        setRefunds((prev) => {
          const exists = prev.some(
            (r) => r.id === serverRefund.id || r.bookingReceiptNo === serverRefund.bookingReceiptNo
          );
          if (exists) {
            return prev.map((r) =>
              r.id === serverRefund.id || r.bookingReceiptNo === serverRefund.bookingReceiptNo
                ? serverRefund
                : r
            );
          }
          return [serverRefund, ...prev];
        });
      }

      if (payload?.booking || payload?.depositRefund) {
        void refreshBootstrap();
        return;
      }

      // Offline demo fallback
      const issues = itemsToSave.filter((i) => i.status === "Issue");
      const totalDeduction = issues.reduce((sum, i) => sum + Math.max(0, i.issueCost || 0), 0);
      const deductionItems = issues.map((i) => ({
        id: `ded-${i.id}`,
        item: i.note ? `${i.label} (${i.note})` : i.label,
        location: "Community Hall",
        photosCount: 0,
        amount: Math.max(0, i.issueCost || 0),
      }));
      const deductionNote =
        issues.length > 0
          ? issues.map((i) => i.note || i.label).join(", ")
          : "Hall checked — zero damage";

      setBookings((prev) =>
        prev.map((b) =>
          b.receiptNo === bookingReceiptNo || b.id === bookingReceiptNo
            ? {
              ...b,
              preInspectionDone: mode === "Before Event" ? true : b.preInspectionDone,
              postInspectionDone: mode === "After Event" ? true : b.postInspectionDone,
              depositStatus:
                mode === "After Event" ? "Ready to Refund" : b.depositStatus,
            }
            : b
        )
      );

      if (mode === "After Event") {
        setRefunds((prev) => {
          const exists = prev.some((r) => r.bookingReceiptNo === bookingReceiptNo);
          if (exists) {
            return prev.map((r) =>
              r.bookingReceiptNo === bookingReceiptNo
                ? {
                  ...r,
                  deductionAmount: totalDeduction,
                  deductionNote,
                  deductionItems,
                  inspectionRef: `INS-${new Date().getFullYear()}-${bookingReceiptNo}-B · ${issues.length} ${issues.length === 1 ? "issue" : "issues"
                    }`,
                  status: r.status === "Refunded" ? "Refunded" : "Ready to Refund",
                }
                : r
            );
          }
          const targetBooking = bookings.find(
            (b) => b.receiptNo === bookingReceiptNo || b.id === bookingReceiptNo
          );
          if (!targetBooking) return prev;
          return [
            {
              id: `ref-${Date.now()}`,
              bookingReceiptNo: targetBooking.receiptNo,
              applicantName: targetBooking.applicantName,
              eventTitle: targetBooking.eventTitle,
              eventDate: targetBooking.dateLabel,
              heldAmount: targetBooking.deposit,
              deductionAmount: totalDeduction,
              deductionNote,
              refundMode: targetBooking.paymentMode || "UPI",
              status: "Ready to Refund",
              collectedLabel: `₹${targetBooking.deposit.toLocaleString("en-IN")} · ${targetBooking.paymentMode || "UPI"
                }`,
              inspectionRef: `INS-${new Date().getFullYear()}-${targetBooking.receiptNo}-B · ${issues.length} ${issues.length === 1 ? "issue" : "issues"
                }`,
              deductionItems,
            },
            ...prev,
          ];
        });
      }
      appendLog(
        "Maintenance",
        `Saved ${mode} inspection for #${bookingReceiptNo}`,
        `${issues.length} issue(s) · Total deduction ₹${totalDeduction.toLocaleString("en-IN")}`
      );
    },
    [hallCheckItems, bookings, appendLog, refreshBootstrap]
  );

  const updateBookingMeter = useCallback(
    async (
      bookingReceiptNo: string,
      input: {
        openingUnit?: number;
        closingUnit?: number;
        electricityRatePerUnit?: number;
        electricityWaived?: boolean;
      }
    ): Promise<{ booking: BookingRecord; unitsConsumed: number | null; electricityCharge: number }> => {
      const res = await fetch(`/api/inspections/${encodeURIComponent(bookingReceiptNo)}/meter`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(payload?.message || `Could not save meter reading (HTTP ${res.status}).`);
      }

      if (payload?.booking) {
        const serverBooking: BookingRecord = payload.booking;
        setBookings((prev) =>
          prev.map((b) =>
            b.id === serverBooking.id || b.receiptNo === serverBooking.receiptNo ? serverBooking : b
          )
        );
        void refreshBootstrap();
        return {
          booking: serverBooking,
          unitsConsumed: payload.unitsConsumed ?? null,
          electricityCharge: Number(payload.electricityCharge || 0),
        };
      }

      const fallback = bookings.find(
        (b) => b.receiptNo === bookingReceiptNo || b.id === bookingReceiptNo
      );
      if (!fallback) {
        throw new Error("Booking not found.");
      }
      return { booking: fallback, unitsConsumed: null, electricityCharge: 0 };
    },
    [bookings, refreshBootstrap]
  );

  const toggleMyCheckIn = useCallback(
    async (geo?: GeoCheckPayload, overrideReason?: string) => {
      const now = getCurrentTimeLabel();
      const userObj = users.find((u) => u.userId === userId);
      const actor =
        userObj?.name ||
        userName ||
        (role === "admin" ? "Trustee / Admin" : "Centre Manager");
      const actorRoleTitle =
        userObj?.role || (role === "admin" ? "Trustee / Admin" : "Centre Manager");
      const checkingIn = !myAttendance.checkedIn;
      const todayISO = getTodayISO();

      const existingTodayForMe = sortAttendancePunchesNewestFirst(
        staffAttendanceLogs.filter(
          (l) =>
            l.dateISO === todayISO &&
            ((l.userId && l.userId.toLowerCase() === userId.toLowerCase()) ||
              l.staffId === `st-${userId}` ||
              l.staffId === userId ||
              l.name.toLowerCase() === actor.toLowerCase())
        )
      );
      const firstCheckInToday =
        existingTodayForMe[existingTodayForMe.length - 1]?.checkInTime || now;

      myAttendanceStore.set((prev) => {
        if (!prev.checkedIn) {
          return {
            checkedIn: true,
            checkInTime: firstCheckInToday,
            checkOutTime: null,
            geoVerified: geo?.withinFence ?? false,
            distanceMeters: geo?.distanceMeters ?? null,
            latitude: geo?.latitude ?? null,
            longitude: geo?.longitude ?? null,
          };
        }
        return {
          checkedIn: false,
          checkInTime: existingTodayForMe[existingTodayForMe.length - 1]?.checkInTime || prev.checkInTime,
          checkOutTime: now,
          geoVerified: geo?.withinFence ?? prev.geoVerified,
          distanceMeters: geo?.distanceMeters ?? prev.distanceMeters,
          latitude: geo?.latitude ?? prev.latitude,
          longitude: geo?.longitude ?? prev.longitude,
        };
      });

      // Update staffAttendance roster immediately in UI (preserving today's earliest check-in)
      setStaffAttendance((prev) => {
        const idx = prev.findIndex(
          (s) => s.name.toLowerCase() === actor.toLowerCase() || s.id === `st-${userId}`
        );
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = {
            ...updated[idx],
            checkInTime: checkingIn ? firstCheckInToday : updated[idx].checkInTime,
            checkOutTime: checkingIn ? "—" : now,
            geoVerified: geo?.withinFence ?? updated[idx].geoVerified,
            status: "Present",
          };
          return updated;
        }
        return [
          {
            id: `st-${userId || Date.now()}`,
            name: actor,
            roleTitle: actorRoleTitle,
            checkInTime: checkingIn ? firstCheckInToday : "—",
            checkOutTime: checkingIn ? "—" : now,
            geoVerified: geo?.withinFence ?? false,
            status: "Present",
            presentDays: 1,
            lateDays: 0,
            absentDays: 0,
          },
          ...prev,
        ];
      });

      // Prepend to staffAttendanceLogs immediately so Admin/Manager views stay synced
      if (checkingIn) {
        setStaffAttendanceLogs((prev) => [
          {
            id: `attlog-${Date.now()}`,
            staffId: `st-${userId}`,
            userId,
            dateISO: todayISO,
            name: actor,
            roleTitle: actorRoleTitle,
            checkInTime: now,
            checkOutTime: "—",
            geoVerified: geo?.withinFence ?? false,
            distanceMeters: geo?.distanceMeters ?? null,
            latitude: geo?.latitude ?? null,
            longitude: geo?.longitude ?? null,
            status: "Present",
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
      } else {
        setStaffAttendanceLogs((prev) =>
          prev.map((log) =>
            log.dateISO === todayISO &&
            log.checkOutTime === "—" &&
            ((log.userId && log.userId.toLowerCase() === userId.toLowerCase()) ||
              log.staffId === `st-${userId}` ||
              log.staffId === userId ||
              log.name.toLowerCase() === actor.toLowerCase())
              ? { ...log, checkOutTime: now, checkOutReason: "manual" }
              : log
          )
        );
      }

      const distLabel =
        geo && typeof geo.distanceMeters === "number"
          ? `${formatDistanceMeters(geo.distanceMeters)} from centre`
          : "GPS verified";
      const coordLabel =
        geo && typeof geo.latitude === "number" && typeof geo.longitude === "number"
          ? ` (${geo.latitude.toFixed(5)}, ${geo.longitude.toFixed(5)})`
          : "";

      addAdminAlert({
        category: "Attendance",
        title: `${actor} ${checkingIn ? "checked in" : "checked out"} · ${distLabel}`,
        detail: `${actor} completed geo-verified ${checkingIn ? "check-in" : "check-out"} at ${now} (${distLabel}${coordLabel}).`,
        href: "/attendance",
        auditAction: `Geo-verified ${checkingIn ? "check-in" : "check-out"}`,
      });

      // Synchronize with backend API
      try {
        const endpoint = checkingIn ? "/api/attendance/check-in" : "/api/attendance/check-out";
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            latitude: geo?.latitude,
            longitude: geo?.longitude,
            dateISO: todayISO,
            overrideReason,
          }),
        });
        if (!res.ok) {
          const errPayload = await res.json().catch(() => null);
          if (errPayload?.message) setWriteError(errPayload.message);
        }
        await refreshBootstrap();
      } catch (err) {
        console.error("Attendance API sync error:", err);
      }
    },
    [myAttendance.checkedIn, role, userId, userName, users, staffAttendanceLogs, addAdminAlert, refreshBootstrap]
  );

  const decideApproval = useCallback(
    async (
      approvalId: string,
      decision: "Approved" | "Rejected",
      adminNote?: string
    ): Promise<void> => {
      if (role !== "admin") {
        setWriteError("Only Admin can decide approval requests.");
        return;
      }
      setWriteError(null);
      const target = approvals.find((a) => a.id === approvalId);
      const cleanNote = adminNote?.trim() || undefined;

      try {
        const res = await fetch(`/api/approvals/${encodeURIComponent(approvalId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: decision,
            ...(cleanNote ? { adminNote: cleanNote } : {}),
          }),
        });
        const payload = await res.json().catch(() => null);
        if (!res.ok) {
          const msg = payload?.message || `Could not ${decision.toLowerCase()} request (HTTP ${res.status}).`;
          setWriteError(msg);
          void refreshBootstrap();
          throw new Error(msg);
        }

        setApprovals((prev) =>
          prev.map((a) =>
            a.id === approvalId
              ? { ...a, status: decision, ...(cleanNote ? { adminNote: cleanNote } : {}) }
              : a
          )
        );
        if (target) {
          if (target.type === "Booking" || target.type === "Free Hall Use") {
            const nextStatus: BookingStatus = decision === "Approved" ? "Confirmed" : "Cancelled";
            setBookings((prev) =>
              prev.map((b) =>
                b.receiptNo === target.referenceNo
                  ? {
                      ...b,
                      status: nextStatus,
                      cancellationReason:
                        decision === "Rejected" ? "Rejected by Admin" : b.cancellationReason,
                    }
                  : b
              )
            );
          } else if (target.type === "Booking Cancellation" && decision === "Approved") {
            setBookings((prev) =>
              prev.map((b) =>
                b.receiptNo === target.referenceNo ? { ...b, status: "Cancelled" } : b
              )
            );
          }
        }
        appendLog("Approval", `${decision} request`, target?.title || approvalId);
        void refreshBootstrap();
      } catch (err) {
        if (err instanceof Error && err.message) {
          setWriteError(err.message);
        } else {
          setWriteError("Network error deciding approval request.");
        }
      }
    },
    [role, approvals, appendLog, refreshBootstrap]
  );

  const markAllNotificationsRead = useCallback(() => {
    const prevNotifs = notificationsStore.getSnapshot();
    notificationsStore.set((prev) => prev.map((n) => ({ ...n, unread: false })));
    fetch("/api/notifications/read-all", { method: "PATCH" })
      .then((res) => {
        if (!res.ok) notificationsStore.set(prevNotifs);
      })
      .catch(() => {
        notificationsStore.set(prevNotifs);
      });
  }, []);

  const toggleNotificationRead = useCallback((notificationId: string) => {
    const prevNotifs = notificationsStore.getSnapshot();
    const current = prevNotifs.find((n) => n.id === notificationId);
    const nextUnread = current ? !current.unread : false;
    notificationsStore.set((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, unread: nextUnread } : n))
    );
    fetch(`/api/notifications/${encodeURIComponent(notificationId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ unread: nextUnread }),
    })
      .then((res) => {
        if (!res.ok) notificationsStore.set(prevNotifs);
      })
      .catch(() => {
        notificationsStore.set(prevNotifs);
      });
  }, []);

  const toggleUserActive = useCallback(
    (targetUserId: string) => {
      setWriteError(null);
      const prevUsers = usersStore.getSnapshot();
      const target = prevUsers.find((u) => u.id === targetUserId);
      const nextActive = target ? !target.active : true;
      usersStore.set((prev) =>
        prev.map((u) => (u.id === targetUserId ? { ...u, active: nextActive } : u))
      );
      appendLog("User", "Changed user active status", targetUserId);

      fetch(`/api/users/${encodeURIComponent(targetUserId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: nextActive }),
      })
        .then(async (res) => {
          if (res.ok) return;
          const payload = await res.json().catch(() => null);
          usersStore.set(prevUsers);
          setWriteError(payload?.message || `Could not update user status (HTTP ${res.status}).`);
        })
        .catch(() => {
          usersStore.set(prevUsers);
          setWriteError("Network error updating user status. Changes were reverted.");
        });
    },
    [appendLog]
  );

  const addUser = useCallback(
    (input: {
      name: string;
      userId: string;
      role: SystemUser["role"];
      password: string;
    }): SystemUser => {
      setWriteError(null);
      const created: SystemUser = {
        id: `u-${Date.now()}`,
        userId: input.userId.trim(),
        name: input.name.trim(),
        role: input.role,
        password: input.password,
        lastLogin: "Not signed in yet",
        active: true,
        approvalStatus: "Approved",
      };
      usersStore.set((prev) => [created, ...prev]);
      appendLog("User", `Added ${created.role} account`, `${created.name} (${created.userId})`);

      fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      })
        .then(async (res) => {
          const payload = await res.json().catch(() => null);
          if (res.ok) {
            if (payload?.user) {
              usersStore.set((prev) =>
                prev.map((u) => (u.id === created.id ? payload.user : u))
              );
            }
            return;
          }
          usersStore.set((prev) => prev.filter((u) => u.id !== created.id));
          setWriteError(payload?.message || `Could not create user (HTTP ${res.status}).`);
        })
        .catch(() => {
          usersStore.set((prev) => prev.filter((u) => u.id !== created.id));
          setWriteError("Network error creating user. Changes were reverted.");
        });

      return created;
    },
    [appendLog]
  );

  const updateUser = useCallback(
    (
      targetUserId: string,
      updates: Partial<
        Pick<SystemUser, "name" | "userId" | "role" | "password" | "active" | "approvalStatus">
      >
    ) => {
      setWriteError(null);
      const prevUsers = usersStore.getSnapshot();
      usersStore.set((prev) =>
        prev.map((u) => {
          if (u.id !== targetUserId) return u;
          return {
            ...u,
            ...updates,
            name: updates.name !== undefined ? updates.name.trim() : u.name,
            userId: updates.userId !== undefined ? updates.userId.trim() : u.userId,
          };
        })
      );
      const changedLabel = updates.password ? "Updated user & password" : "Updated user details";
      appendLog(
        "User",
        changedLabel,
        `${updates.name || targetUserId}${updates.role ? ` · ${updates.role}` : ""}`
      );

      fetch(`/api/users/${encodeURIComponent(targetUserId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      })
        .then(async (res) => {
          if (res.ok) return;
          const payload = await res.json().catch(() => null);
          usersStore.set(prevUsers);
          setWriteError(payload?.message || `Could not update user (HTTP ${res.status}).`);
        })
        .catch(() => {
          usersStore.set(prevUsers);
          setWriteError("Network error updating user. Changes were reverted.");
        });
    },
    [appendLog]
  );

  const decideUserApproval = useCallback(
    (targetUserId: string, decision: "Approved" | "Rejected") => {
      setWriteError(null);
      const prevUsers = usersStore.getSnapshot();
      const nextActive = decision === "Approved";
      usersStore.set((prev) =>
        prev.map((u) =>
          u.id === targetUserId ? { ...u, approvalStatus: decision, active: nextActive } : u
        )
      );
      appendLog("Approval", `${decision} user access`, targetUserId);

      fetch(`/api/users/${encodeURIComponent(targetUserId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approvalStatus: decision, active: nextActive }),
      })
        .then(async (res) => {
          if (res.ok) return;
          const payload = await res.json().catch(() => null);
          usersStore.set(prevUsers);
          setWriteError(payload?.message || `Could not update user approval (HTTP ${res.status}).`);
        })
        .catch(() => {
          usersStore.set(prevUsers);
          setWriteError("Network error updating user approval. Changes were reverted.");
        });
    },
    [appendLog]
  );

  const removeUser = useCallback(
    (targetUserId: string) => {
      setWriteError(null);
      const prevUsers = usersStore.getSnapshot();
      const target = prevUsers.find((u) => u.id === targetUserId);
      usersStore.set((prev) => prev.filter((u) => u.id !== targetUserId));
      appendLog(
        "User",
        "Removed user account",
        target ? `${target.name} (${target.userId})` : targetUserId
      );

      fetch(`/api/users/${encodeURIComponent(targetUserId)}`, {
        method: "DELETE",
      })
        .then(async (res) => {
          if (res.ok) return;
          const payload = await res.json().catch(() => null);
          usersStore.set(prevUsers);
          setWriteError(payload?.message || `Could not remove user (HTTP ${res.status}).`);
        })
        .catch(() => {
          usersStore.set(prevUsers);
          setWriteError("Network error removing user. Changes were reverted.");
        });
    },
    [appendLog]
  );

  const updateSystemSettings = useCallback(
    async (updates: Partial<SystemSettingsState>): Promise<boolean> => {
      setWriteError(null);
      const prevSettings = settingsStore.getSnapshot();
      const nextState = { ...prevSettings, ...updates };
      settingsStore.set(nextState);
      appendLog(
        "Settings",
        "Updated admin settings",
        `Geo-fence ${nextState.geofenceRadiusMeters} m`
      );

      try {
        const res = await fetch("/api/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(nextState),
        });
        const payload = await res.json().catch(() => null);
        if (!res.ok) {
          settingsStore.set(prevSettings);
          setWriteError(payload?.message || `Could not save settings (HTTP ${res.status}).`);
          return false;
        }
        if (payload?.settings) {
          settingsStore.set((prev) => ({ ...prev, ...payload.settings }));
        }
        return true;
      } catch {
        settingsStore.set(prevSettings);
        setWriteError("Network error saving settings. Changes were reverted.");
        return false;
      }
    },
    [appendLog]
  );

  const resetSystemSettings = useCallback(async (): Promise<boolean> => {
    setWriteError(null);
    const prevSettings = settingsStore.getSnapshot();
    settingsStore.set(DEFAULT_SYSTEM_SETTINGS);
    appendLog("Settings", "Reset settings to defaults", "Restored centre & pricing defaults");

    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(DEFAULT_SYSTEM_SETTINGS),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        settingsStore.set(prevSettings);
        setWriteError(payload?.message || `Could not reset settings (HTTP ${res.status}).`);
        return false;
      }
      if (payload?.settings) {
        settingsStore.set((prev) => ({ ...prev, ...payload.settings }));
      }
      return true;
    } catch {
      settingsStore.set(prevSettings);
      setWriteError("Network error resetting settings. Changes were reverted.");
      return false;
    }
  }, [appendLog]);

  const resetTestData = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
    totalDeleted?: number;
  }> => {
    setWriteError(null);
    try {
      const res = await fetch("/api/settings/reset-test-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "CLEAR_TEST_DATA" }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        const message = payload?.message || `Could not clear test data (HTTP ${res.status}).`;
        setWriteError(message);
        return { ok: false, error: message };
      }

      setActionItems([]);
      setBookings([]);
      setApplicants([]);
      setPayments([]);
      setExpenses([]);
      setRefunds([]);
      setTickets([]);
      setStaffAttendance([]);
      setStaffAttendanceLogs([]);
      setApprovals([]);
      setLastCompleted(null);
      setLiveAlertBanner(null);
      seenNotifIdsRef.current = new Set();
      notificationsStore.set([]);
      auditLogsStore.set([]);
      myAttendanceStore.set(INITIAL_MY_ATTENDANCE);
      await refreshBootstrap();

      return {
        ok: true,
        totalDeleted: Number(payload?.totalDeleted ?? 0),
      };
    } catch {
      const message = "Network error clearing test data. Please try again.";
      setWriteError(message);
      return { ok: false, error: message };
    }
  }, [refreshBootstrap]);

  const refreshSessions = useCallback(async () => {
    if (role !== "admin") return;
    try {
      const res = await fetch("/api/sessions", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (Array.isArray(data?.sessions)) {
        setSessions(data.sessions);
        if (typeof data.currentSessionId === "string" || data.currentSessionId === null) {
          setCurrentSessionId(data.currentSessionId);
        }
      }
    } catch {
      // Ignore network hiccup
    }
  }, [role]);

  const revokeSession = useCallback(
    async (sessionId: string): Promise<{ ok: boolean; error?: string }> => {
      setWriteError(null);
      try {
        const res = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/revoke`, {
          method: "POST",
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          const msg = data?.message || `Could not sign out session (HTTP ${res.status}).`;
          setWriteError(msg);
          return { ok: false, error: msg };
        }
        if (data?.revokedCurrent) {
          await fetch("/api/auth/logout?clearOnly=1", { method: "POST" }).catch(() => {});
          window.location.href = "/login?reason=session_revoked";
          return { ok: true };
        }
        if (Array.isArray(data?.sessions)) {
          setSessions(data.sessions);
        } else {
          await refreshSessions();
        }
        void refreshBootstrap();
        return { ok: true };
      } catch {
        const msg = "Network error signing out session.";
        setWriteError(msg);
        return { ok: false, error: msg };
      }
    },
    [refreshSessions, refreshBootstrap]
  );

  const pingSessionLocation = useCallback(
    async (targetId: string): Promise<SessionLocationPingResult> => {
      if (role !== "admin") {
        return { ok: false, error: "Only Admin can ping user locations." };
      }
      try {
        const res = await fetch(`/api/sessions/${encodeURIComponent(targetId)}/ping-location`, {
          method: "POST",
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          return {
            ok: false,
            error: data?.message || `Could not ping location (HTTP ${res.status}).`,
          };
        }
        if (Array.isArray(data?.sessions)) {
          setSessions(data.sessions);
        }
        if (data?.autoClosedNow) {
          void refreshBootstrap();
        } else if (data?.status && data.status !== "no_session") {
          window.setTimeout(() => {
            void refreshSessions();
          }, 3500);
        }
        return { ok: true, ...data };
      } catch {
        return { ok: false, error: "Network error checking user location." };
      }
    },
    [role, refreshBootstrap, refreshSessions]
  );

  const revokeOtherSessions = useCallback(async (): Promise<{
    ok: boolean;
    revokedCount?: number;
    error?: string;
  }> => {
    setWriteError(null);
    try {
      const res = await fetch("/api/sessions/revoke-others", { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const msg = data?.message || `Could not sign out other sessions (HTTP ${res.status}).`;
        setWriteError(msg);
        return { ok: false, error: msg };
      }
      if (Array.isArray(data?.sessions)) {
        setSessions(data.sessions);
      } else {
        await refreshSessions();
      }
      return { ok: true, revokedCount: Number(data?.revokedCount ?? 0) };
    } catch {
      const msg = "Network error signing out other sessions.";
      setWriteError(msg);
      return { ok: false, error: msg };
    }
  }, [refreshSessions]);

  const updateRolePermission = useCallback(
    (
      roleName: SystemUser["role"],
      moduleName: string,
      field: "canView" | "canCreate" | "canEdit" | "canApprove",
      value: boolean
    ) => {
      if (roleName === "Admin") return;
      setWriteError(null);
      const prevPerms = rolePermissionsStore.getSnapshot();
      let updatedSnapshot: RolePermissionItem[] = [];
      rolePermissionsStore.set((prev) => {
        const applyFieldChange = (row: RolePermissionItem): RolePermissionItem => {
          const nextRow = { ...row, [field]: value };
          if (field === "canView" && !value) {
            nextRow.canCreate = false;
            nextRow.canEdit = false;
          } else if ((field === "canCreate" || field === "canEdit") && value) {
            nextRow.canView = true;
          }
          return nextRow;
        };

        const exists = prev.some((p) => p.role === roleName && p.module === moduleName);
        updatedSnapshot = exists
          ? prev.map((p) =>
              p.role === roleName && p.module === moduleName ? applyFieldChange(p) : p
            )
          : [
              ...prev,
              applyFieldChange({
                id: `rp-${roleName.toLowerCase()}-${moduleName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`,
                role: roleName,
                module: moduleName,
                canView: false,
                canCreate: false,
                canEdit: false,
                canApprove: false,
              }),
            ];
        return updatedSnapshot;
      });
      appendLog("Settings", `Updated ${roleName} permissions`, `${moduleName} (${field}=${value})`);

      fetch("/api/permissions", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ permissions: updatedSnapshot }),
      })
        .then(async (res) => {
          if (res.ok) return;
          const payload = await res.json().catch(() => null);
          rolePermissionsStore.set(prevPerms);
          setWriteError(payload?.message || `Could not save permissions (HTTP ${res.status}).`);
        })
        .catch(() => {
          rolePermissionsStore.set(prevPerms);
          setWriteError("Network error saving permissions. Changes were reverted.");
        });
    },
    [appendLog]
  );

  return (
    <DashboardContext.Provider
      value={{
        role,
        systemRole,
        hasPermission,
        userId,
        userName,
        isHydrated,
        writeError,
        clearWriteError,
        liveAlertBanner,
        dismissLiveAlert,
        actionItems,
        actionCount: actionItems.length,
        unreadAlertCount,
        lastCompleted,
        completeAction,
        undoAction,
        clearUndoNotice,
        isMobileSidebarOpen,
        openMobileSidebar,
        closeMobileSidebar,
        toggleMobileSidebar,
        bookings,
        applicants,
        payments,
        expenses,
        refunds,
        tickets,
        hallCheckMode,
        setHallCheckMode,
        hallCheckItems,
        staffAttendance,
        staffAttendanceLogs,
        myAttendance,
        approvals,
        notifications,
        auditLogs,
        users,
        sessions,
        currentSessionId,
        rolePermissions,
        systemSettings,
        addBooking,
        updateBooking,
        cancelBooking,
        deleteBooking,
        updateBookingStatus,
        addApplicant,
        updateApplicant,
        recordPayment,
        addExpense,
        processRefund,
        updateDepositRefund,
        sendPaymentReminders,
        addMaintenanceTicket,
        updateTicketStatus,
        setHallCheckItemStatus,
        saveInspectionToDepositRefund,
        updateBookingMeter,
        toggleMyCheckIn,
        addAdminAlert,
        decideApproval,
        markAllNotificationsRead,
        toggleNotificationRead,
        toggleUserActive,
        addUser,
        updateUser,
        decideUserApproval,
        removeUser,
        updateSystemSettings,
        resetSystemSettings,
        resetTestData,
        refreshSessions,
        pingSessionLocation,
        revokeSession,
        revokeOtherSessions,
        updateRolePermission,
      }}
    >
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboard() {
  const context = useContext(DashboardContext);
  if (!context) {
    throw new Error("useDashboard must be used within a DashboardProvider");
  }
  return context;
}
