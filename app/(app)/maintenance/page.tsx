"use client";

import React, { Suspense, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useDashboard } from "@/lib/context/DashboardContext";
import type { MaintenanceTicket, StoredPhoto } from "@/lib/mock/dashboard";
import PageShell from "@/components/common/PageShell";
import StatusBadge from "@/components/common/StatusBadge";
import PropertyInspectionView from "@/components/features/PropertyInspectionView";
import { compressImageFiles } from "@/lib/utils/imageCompression";

function getTicketPhotoCount(t: MaintenanceTicket): number {
  if (typeof t.photoCount === "number") return t.photoCount;
  if (!Array.isArray(t.photos)) return 0;
  return t.photos.filter(
    (p) =>
      typeof p === "object" &&
      p !== null &&
      (Boolean(p.hasImage) || (typeof p.dataUrl === "string" && p.dataUrl.startsWith("data:image/")))
  ).length;
}

function getInlinePhotos(photos?: Array<string | StoredPhoto>): StoredPhoto[] {
  if (!Array.isArray(photos)) return [];
  return photos.filter(
    (p): p is StoredPhoto =>
      typeof p === "object" &&
      p !== null &&
      typeof p.dataUrl === "string" &&
      p.dataUrl.startsWith("data:image/")
  );
}

const STATUS_TABS: Array<"All" | MaintenanceTicket["status"]> = [
  "All",
  "Pending",
  "Approved",
  "In Progress",
  "Completed",
];

const CATEGORIES = [
  "All",
  "Electrical",
  "Plumbing",
  "AC / Fans",
  "Carpentry",
  "Civil",
  "Furniture",
  "Cleaning",
];

function MaintenanceContent() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");

  const { role, tickets, updateTicketStatus, hasPermission } = useDashboard();
  const isAdmin = role === "admin";
  const canCreateTicket = hasPermission("Maintenance", "canCreate");

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState<"All" | MaintenanceTicket["status"]>("All");
  const [galleryTicket, setGalleryTicket] = useState<{
    ticketNo: string;
    title: string;
    photos: StoredPhoto[];
    activeIdx: number;
  } | null>(null);
  const [loadingTicketId, setLoadingTicketId] = useState<string | null>(null);
  const [updatingTicketId, setUpdatingTicketId] = useState<string | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [modalAdminNote, setModalAdminNote] = useState("");
  const [modalCompletionNote, setModalCompletionNote] = useState("");
  const [completionPhotos, setCompletionPhotos] = useState<StoredPhoto[]>([]);
  const [compressingCompletion, setCompressingCompletion] = useState(false);
  const [photoCache, setPhotoCache] = useState<Record<string, StoredPhoto[]>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const selectedTicket = useMemo(
    () => (selectedTicketId ? tickets.find((t) => t.id === selectedTicketId) || null : null),
    [tickets, selectedTicketId]
  );

  const fetchPhotosForTicket = async (t: MaintenanceTicket): Promise<StoredPhoto[]> => {
    const cached = photoCache[t.id];
    if (cached && cached.length > 0) return cached;
    const inline = getInlinePhotos(t.photos);
    if (inline.length > 0) {
      setPhotoCache((prev) => ({ ...prev, [t.id]: inline }));
      return inline;
    }
    if (getTicketPhotoCount(t) === 0) return [];
    setLoadingTicketId(t.id);
    setActionError(null);
    try {
      const res = await fetch(`/api/tickets/${encodeURIComponent(t.id)}/photos`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setActionError(data?.message || "Could not load ticket photos.");
        return [];
      }
      const loaded = getInlinePhotos(data?.photos);
      if (loaded.length > 0) {
        setPhotoCache((prev) => ({ ...prev, [t.id]: loaded }));
      }
      return loaded;
    } catch {
      setActionError("Network error loading ticket photos.");
      return [];
    } finally {
      setLoadingTicketId(null);
    }
  };

  const openTicketPhotos = async (t: MaintenanceTicket) => {
    const loaded = await fetchPhotosForTicket(t);
    if (loaded.length === 0) {
      setActionError("No valid image data found for this ticket.");
      return;
    }
    setGalleryTicket({ ticketNo: t.ticketNo, title: t.title, photos: loaded, activeIdx: 0 });
  };

  const openTicketDetail = (t: MaintenanceTicket) => {
    setSelectedTicketId(t.id);
    setModalAdminNote(t.adminNote || "");
    setModalCompletionNote(t.completionNote || "");
    setCompletionPhotos([]);
    if (getTicketPhotoCount(t) > 0 && !photoCache[t.id]) {
      void fetchPhotosForTicket(t);
    }
  };

  const handleCompletionPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setCompressingCompletion(true);
    setActionError(null);
    try {
      const compressed = await compressImageFiles(files);
      const tagged = compressed.map((p) => ({
        ...p,
        name: p.name.startsWith("After") ? p.name : `After · ${p.name}`,
      }));
      setCompletionPhotos((prev) => [...prev, ...tagged].slice(0, 6));
    } catch {
      setActionError("Could not process completion photo.");
    } finally {
      setCompressingCompletion(false);
      e.target.value = "";
    }
  };

  const handleStatusChange = async (
    ticketId: string,
    nextStatus: MaintenanceTicket["status"],
    extra?: { adminNote?: string; completionNote?: string; photos?: MaintenanceTicket["photos"] }
  ) => {
    setActionError(null);
    setUpdatingTicketId(ticketId);
    try {
      await updateTicketStatus(ticketId, nextStatus, extra);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not update ticket status.");
    } finally {
      setUpdatingTicketId(null);
    }
  };

  const baseFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tickets.filter((t) => {
      const matchesCat = categoryFilter === "All" || t.category === categoryFilter;
      const matchesQ =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.ticketNo.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (t.subCategory || "").toLowerCase().includes(q) ||
        t.location.toLowerCase().includes(q) ||
        t.dateLabel.toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
  }, [tickets, query, categoryFilter]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { All: baseFiltered.length };
    for (const s of STATUS_TABS) {
      if (s !== "All") {
        map[s] = baseFiltered.filter((t) => t.status === s).length;
      }
    }
    return map;
  }, [baseFiltered]);

  const rows = useMemo(() => {
    if (statusFilter === "All") return baseFiltered;
    return baseFiltered.filter((t) => t.status === statusFilter);
  }, [baseFiltered, statusFilter]);

  if (tabParam === "check") {
    return <PropertyInspectionView />;
  }

  return (
    <PageShell hideHeader>
      <div className="space-y-4">
        {/* Heading Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[12px] font-medium text-[#5B6474]">
              Facility · Tickets, quotations & approvals
            </div>
            <h1 style={{ color: "#0B2A5B", fontSize: "23px", fontWeight: 700 }}>
              Maintenance Requests
            </h1>
          </div>

          <Link
            href="/inspections"
            style={{ minHeight: "40px" }}
            className="interactive-btn px-4 py-2 rounded-xl bg-white border border-[#EFE4CC] text-[#0B2A5B] text-[13px] font-bold inline-flex items-center gap-1.5"
          >
            <ClipboardCheck className="w-4 h-4 text-[#C9971C]" />
            <span>Property Inspections</span>
          </Link>
        </div>

        {actionError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#C62828] text-[13px] font-semibold flex items-center justify-between gap-2">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-[#C62828] hover:underline text-[12px] font-bold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Search + Category + New Request Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[230px]">
            <Search className="w-4 h-4 text-[#5B6474] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by request no, category, location or date"
              style={{ minHeight: "42px" }}
              className="w-full pl-10 pr-4 rounded-xl border border-[#EFE4CC] bg-white text-[13.5px] text-[#14213D] focus:outline-none focus:ring-2 focus:ring-[#E2B544]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            style={{ minHeight: "42px" }}
            aria-label="Filter by category"
            className="rounded-xl border border-[#EFE4CC] bg-white px-3.5 text-[13px] font-semibold text-[#0B2A5B]"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === "All" ? "All Categories" : c}
              </option>
            ))}
          </select>

          {canCreateTicket && (
            <Link
              href="/maintenance/new"
              style={{
                minHeight: "42px",
                background: "linear-gradient(135deg, #071E47 0%, #0B2A5B 100%)",
                color: "#FFFFFF",
                borderRadius: "10px",
              }}
              className="interactive-btn px-4 py-2 text-[13px] font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>New Request</span>
            </Link>
          )}
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_TABS.map((s) => {
            const active = statusFilter === s;
            return (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-[13px] font-semibold cursor-pointer border transition-all ${
                  active
                    ? "bg-[#0B2A5B] text-white border-[#0B2A5B]"
                    : "bg-white text-[#14213D] border-[#EFE4CC] hover:border-[#E2B544]"
                }`}
              >
                <span>{s}</span>
                <span
                  className={`min-w-[20px] h-[20px] px-1.5 rounded-full text-[11px] font-bold inline-flex items-center justify-center ${
                    active ? "bg-[#E2B544] text-[#041535]" : "bg-[#FAF5EB] text-[#0B2A5B]"
                  }`}
                >
                  {counts[s] || 0}
                </span>
              </button>
            );
          })}
        </div>

        {/* MOBILE & TABLET CARDS */}
        <div className="xl:hidden space-y-3">
          {rows.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#EFE4CC] p-6 text-center text-[13.5px] text-[#5B6474]">
              No maintenance requests match this filter.
            </div>
          ) : (
            rows.map((t) => {
              const isBusy = updatingTicketId === t.id;
              return (
                <div
                  key={t.id}
                  onClick={() => openTicketDetail(t)}
                  className="bg-white rounded-2xl border border-[#EFE4CC] hover:border-[#E2B544] p-4 space-y-2.5 shadow-2xs cursor-pointer transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#0B2A5B] text-[15px]">{t.title}</div>
                      <div className="notranslate text-[12px] text-[#5B6474]">{t.ticketNo}</div>
                    </div>
                    <StatusBadge status={t.status} />
                  </div>
                  <div className="text-[12.5px] text-[#5B6474]">
                    {t.category}
                    {t.subCategory ? ` › ${t.subCategory}` : ""} · {t.location}
                  </div>
                  {t.adminNote && (
                    <div className="rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] px-3 py-2 text-[12px] text-[#0B2A5B] flex items-start gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-[#1D4ED8] mt-0.5 shrink-0" />
                      <span>
                        <strong className="text-[#1D4ED8]">Admin:</strong> {t.adminNote}
                      </span>
                    </div>
                  )}
                  {getTicketPhotoCount(t) > 0 && (
                    <button
                      type="button"
                      disabled={loadingTicketId === t.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        void openTicketPhotos(t);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAF5EB] border border-[#E5D9BF] text-[#0B2A5B] text-[12px] font-bold cursor-pointer hover:bg-[#FEF5DD]/60"
                    >
                      {loadingTicketId === t.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ImageIcon className="w-3.5 h-3.5 text-[#C9971C]" />
                      )}
                      <span>
                        View {getTicketPhotoCount(t)} photo{getTicketPhotoCount(t) > 1 ? "s" : ""}
                      </span>
                    </button>
                  )}
                  <div className="flex items-center justify-between pt-1.5 border-t border-[#F1ECE1] text-[12.5px]">
                    <span className="notranslate font-bold text-[#0B2A5B]">
                      ₹{t.estimatedCost.toLocaleString("en-IN")}
                    </span>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={t.priority} />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openTicketDetail(t);
                        }}
                        className="tap text-[12px] font-bold text-[#8A6200] hover:underline cursor-pointer"
                      >
                        Details →
                      </button>
                    </div>
                  </div>

                  {/* Mobile Next-Step Action Buttons */}
                  {((t.status === "Pending" && isAdmin) ||
                    t.status === "Approved" ||
                    t.status === "In Progress") && (
                    <div
                      className="pt-2 flex flex-wrap items-center gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {t.status === "Pending" && isAdmin && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleStatusChange(t.id, "Approved")}
                          className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#1D4ED8] text-white text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>Approve</span>
                        </button>
                      )}
                      {t.status === "Approved" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleStatusChange(t.id, "In Progress")}
                          className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#6D28D9] text-white text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                          <span>Start Work</span>
                        </button>
                      )}
                      {t.status === "In Progress" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openTicketDetail(t)}
                          className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#15803D] text-white text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Mark Completed</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* DESKTOP TABLE (matches 4.13) */}
        <div
          style={{
            backgroundColor: "#FFFFFF",
            border: "1.5px solid #EFE4CC",
            borderRadius: "18px",
          }}
          className="hidden xl:block overflow-hidden shadow-2xs"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[840px]">
              <thead>
                <tr className="border-b border-[#F1ECE1] bg-[#FAF7F2]/70 text-[12px] font-semibold text-[#5B6474]">
                  <th className="py-3.5 px-5">Request</th>
                  {isAdmin && <th className="py-3.5 px-3">Category</th>}
                  {isAdmin && <th className="py-3.5 px-3">Location</th>}
                  <th className="py-3.5 px-3">Priority</th>
                  <th className="py-3.5 px-3 text-right">Est. Cost</th>
                  <th className="py-3.5 px-3">Files</th>
                  <th className="py-3.5 px-3">Raised</th>
                  <th className="py-3.5 px-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1ECE1] text-[13.5px]">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 8 : 6} className="py-12 text-center text-[#5B6474]">
                      No maintenance requests match your filter.
                    </td>
                  </tr>
                ) : (
                  rows.map((t) => (
                    <tr
                      key={t.id}
                      onClick={() => openTicketDetail(t)}
                      className="hover:bg-[#FAF7F2]/80 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-5">
                        <div className="font-bold text-[#0B2A5B]">{t.title}</div>
                        <div className="notranslate text-[11.5px] text-[#5B6474]">
                          {t.ticketNo}
                        </div>
                        {t.adminNote && (
                          <div className="mt-1 text-[11.5px] text-[#1D4ED8] font-medium truncate max-w-[260px]">
                            Admin: {t.adminNote}
                          </div>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="py-3.5 px-3 text-[#14213D]">
                          {t.category}
                          {t.subCategory ? ` › ${t.subCategory}` : ""}
                        </td>
                      )}
                      {isAdmin && <td className="py-3.5 px-3 text-[#5B6474]">{t.location}</td>}
                      <td className="py-3.5 px-3">
                        <StatusBadge status={t.priority} />
                      </td>
                      <td className="notranslate py-3.5 px-3 text-right font-bold text-[#0B2A5B]">
                        ₹{t.estimatedCost.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3.5 px-3 text-[#5B6474]">
                        <div className="space-y-1.5">
                          <div className="text-[12px]">
                            {t.attachmentsLabel ||
                              (t.quotations?.length
                                ? `${t.quotations.length} quotation(s)`
                                : "—")}
                          </div>
                          {getTicketPhotoCount(t) > 0 && (
                            <button
                              type="button"
                              disabled={loadingTicketId === t.id}
                              onClick={() => void openTicketPhotos(t)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF5EB] border border-[#E5D9BF] hover:border-[#0B2A5B] text-[#0B2A5B] text-[11.5px] font-bold cursor-pointer"
                            >
                              {loadingTicketId === t.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <ImageIcon className="w-3.5 h-3.5 text-[#C9971C]" />
                              )}
                              <span>
                                View {getTicketPhotoCount(t)} photo
                                {getTicketPhotoCount(t) > 1 ? "s" : ""}
                              </span>
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-[12.5px] text-[#5B6474]">
                        <div>{t.dateLabel}</div>
                        <div>by {t.raisedBy}</div>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-2">
                          <StatusBadge status={t.status} />
                          {t.status === "Pending" && isAdmin && (
                            <button
                              type="button"
                              disabled={updatingTicketId === t.id}
                              onClick={() => void handleStatusChange(t.id, "Approved")}
                              className="text-[11.5px] font-bold text-[#1D4ED8] hover:underline cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                            >
                              {updatingTicketId === t.id && <Loader2 className="w-3 h-3 animate-spin" />}
                              <span>Approve</span>
                            </button>
                          )}
                          {t.status === "Approved" && (
                            <button
                              type="button"
                              disabled={updatingTicketId === t.id}
                              onClick={() => void handleStatusChange(t.id, "In Progress")}
                              className="text-[11.5px] font-bold text-[#6D28D9] hover:underline cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                            >
                              {updatingTicketId === t.id && <Loader2 className="w-3 h-3 animate-spin" />}
                              <span>Start Work</span>
                            </button>
                          )}
                          {t.status === "In Progress" && (
                            <button
                              type="button"
                              disabled={updatingTicketId === t.id}
                              onClick={() => openTicketDetail(t)}
                              className="text-[11.5px] font-bold text-[#15803D] hover:underline cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                            >
                              <span>Mark Completed</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Ticket Detail & Workflow Modal */}
      {selectedTicket && typeof document !== "undefined" && createPortal(
        <div
          onClick={() => setSelectedTicketId(null)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Ticket ${selectedTicket.ticketNo}`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-[#EFE4CC] shadow-2xl w-full max-w-xl max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 bg-[#FAF7F2] border-b border-[#EFE4CC] flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="notranslate text-[12px] font-bold text-[#5B6474]">
                    {selectedTicket.ticketNo}
                  </span>
                  <StatusBadge status={selectedTicket.status} />
                  <StatusBadge status={selectedTicket.priority} />
                </div>
                <h2 className="text-[17px] font-extrabold text-[#0B2A5B] leading-snug">
                  {selectedTicket.title}
                </h2>
                <div className="text-[12.5px] text-[#5B6474]">
                  {selectedTicket.category}
                  {selectedTicket.subCategory ? ` › ${selectedTicket.subCategory}` : ""} ·{" "}
                  {selectedTicket.location}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTicketId(null)}
                aria-label="Close ticket details"
                className="w-8 h-8 rounded-full bg-white border border-[#EFE4CC] text-[#0B2A5B] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-[#FAF7F2] border border-[#EFE4CC] px-3 py-2">
                  <div className="text-[10.5px] font-semibold uppercase text-[#7A8291]">
                    Estimated Cost
                  </div>
                  <div className="notranslate text-[14px] font-extrabold text-[#0B2A5B]">
                    ₹{selectedTicket.estimatedCost.toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="rounded-xl bg-[#FAF7F2] border border-[#EFE4CC] px-3 py-2">
                  <div className="text-[10.5px] font-semibold uppercase text-[#7A8291]">
                    Raised By
                  </div>
                  <div className="text-[13px] font-bold text-[#0B2A5B]">
                    {selectedTicket.raisedBy}
                  </div>
                </div>
                <div className="rounded-xl bg-[#FAF7F2] border border-[#EFE4CC] px-3 py-2">
                  <div className="text-[10.5px] font-semibold uppercase text-[#7A8291]">
                    Date
                  </div>
                  <div className="text-[13px] font-bold text-[#0B2A5B]">
                    {selectedTicket.dateLabel}
                  </div>
                </div>
              </div>

              {selectedTicket.adminNote && (
                <div className="rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] p-3.5">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-[#1D4ED8] mb-1">
                    Admin Instructions / Note
                  </div>
                  <p className="text-[13px] font-medium text-[#0B2A5B] whitespace-pre-wrap">
                    {selectedTicket.adminNote}
                  </p>
                </div>
              )}

              {selectedTicket.completionNote && (
                <div className="rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] p-3.5">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-[#15803D] mb-1">
                    Completion Note
                  </div>
                  <p className="text-[13px] font-medium text-[#14213D] whitespace-pre-wrap">
                    {selectedTicket.completionNote}
                  </p>
                </div>
              )}

              {selectedTicket.description && (
                <div className="rounded-xl bg-[#FAF7F2] border border-[#EFE4CC] p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#7A8291] mb-1">
                    Description
                  </div>
                  <p className="text-[13px] text-[#14213D] whitespace-pre-wrap">
                    {selectedTicket.description}
                  </p>
                </div>
              )}

              {selectedTicket.blockHall && (
                <div className="rounded-xl bg-[#F5F3FF] border border-[#DDD6FE] p-3 text-[12.5px] text-[#4C1D95] flex items-center gap-2">
                  <Calendar className="w-4 h-4 shrink-0" />
                  <span>
                    <strong>Hall Block:</strong> {selectedTicket.blockDateISO}{" "}
                    {selectedTicket.blockFrom && selectedTicket.blockTo
                      ? `(${selectedTicket.blockFrom} – ${selectedTicket.blockTo})`
                      : ""}
                  </span>
                </div>
              )}

              {selectedTicket.quotations && selectedTicket.quotations.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#0B2A5B]">
                    <FileText className="w-3.5 h-3.5 text-[#C9971C]" />
                    <span>Vendor Quotations ({selectedTicket.quotations.length})</span>
                  </div>
                  <div className="rounded-xl border border-[#EFE4CC] divide-y divide-[#EFE4CC]">
                    {selectedTicket.quotations.map((q) => (
                      <div
                        key={q.id}
                        className="px-3.5 py-2 flex items-center justify-between text-[13px]"
                      >
                        <span className="font-semibold text-[#0B2A5B]">{q.vendor}</span>
                        <span className="notranslate font-bold text-[#0B2A5B]">
                          ₹{Number(q.amount || 0).toLocaleString("en-IN")}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {getTicketPhotoCount(selectedTicket) > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#0B2A5B]">
                    <ImageIcon className="w-3.5 h-3.5 text-[#C9971C]" />
                    <span>Photos ({getTicketPhotoCount(selectedTicket)})</span>
                  </div>
                  {loadingTicketId === selectedTicket.id ? (
                    <div className="flex items-center gap-2 text-[12.5px] text-[#5B6474] py-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Loading photos...</span>
                    </div>
                  ) : (photoCache[selectedTicket.id] || getInlinePhotos(selectedTicket.photos)).length > 0 ? (
                    <div className="grid grid-cols-3 gap-2">
                      {(photoCache[selectedTicket.id] || getInlinePhotos(selectedTicket.photos)).map(
                        (ph, idx) => (
                          <button
                            key={ph.id}
                            type="button"
                            onClick={() =>
                              setGalleryTicket({
                                ticketNo: selectedTicket.ticketNo,
                                title: selectedTicket.title,
                                photos:
                                  photoCache[selectedTicket.id] ||
                                  getInlinePhotos(selectedTicket.photos),
                                activeIdx: idx,
                              })
                            }
                            className="aspect-square rounded-xl overflow-hidden border border-[#EFE4CC] cursor-pointer"
                          >
                            <img
                              src={ph.dataUrl}
                              alt={ph.name}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        )
                      )}
                    </div>
                  ) : null}
                </div>
              )}

              {/* Optional Admin Note when Pending & Admin */}
              {selectedTicket.status === "Pending" && isAdmin && (
                <div>
                  <label className="block text-[12px] font-bold text-[#0B2A5B] mb-1">
                    Instructions / Note for Manager (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={modalAdminNote}
                    onChange={(e) => setModalAdminNote(e.target.value)}
                    placeholder="Add instructions or budget note for the Manager..."
                    className="w-full rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] px-3 py-2 text-[13px]"
                  />
                </div>
              )}

              {/* Completion Note & Completion Photo Upload when In Progress */}
              {selectedTicket.status === "In Progress" && (
                <div className="space-y-3 rounded-2xl bg-[#ECFDF5]/60 border border-[#BBF7D0] p-3.5">
                  <div>
                    <label className="block text-[12px] font-bold text-[#0B2A5B] mb-1">
                      Submit Completion Photo (After-Repair Proof)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="min-h-[42px] px-3 py-2 rounded-xl border border-dashed border-[#15803D]/50 bg-white text-[#15803D] text-[12px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#ECFDF5]">
                        <FolderOpen className="w-4 h-4 shrink-0" />
                        <span>Upload Photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={handleCompletionPhotoUpload}
                          className="sr-only"
                        />
                      </label>
                      <label className="min-h-[42px] px-3 py-2 rounded-xl border border-dashed border-[#0B2A5B]/40 bg-white text-[#0B2A5B] text-[12px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#FAF7F2]">
                        <Camera className="w-4 h-4 shrink-0" />
                        <span>Take Photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handleCompletionPhotoUpload}
                          className="sr-only"
                        />
                      </label>
                    </div>
                    {compressingCompletion && (
                      <div className="flex items-center gap-1.5 text-[11.5px] text-[#0B2A5B] mt-1.5 font-semibold">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Compressing photo...</span>
                      </div>
                    )}
                    {completionPhotos.length > 0 && (
                      <div className="grid grid-cols-3 gap-2 mt-2">
                        {completionPhotos.map((ph) => (
                          <div
                            key={ph.id}
                            className="relative aspect-square rounded-xl overflow-hidden border border-[#15803D]/40 bg-white"
                          >
                            <img
                              src={ph.dataUrl}
                              alt={ph.name}
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setCompletionPhotos((prev) => prev.filter((x) => x.id !== ph.id))
                              }
                              aria-label="Remove completion photo"
                              className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-[12px] font-bold text-[#0B2A5B] mb-1">
                      Completion Note (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={modalCompletionNote}
                      onChange={(e) => setModalCompletionNote(e.target.value)}
                      placeholder="Summary of repair completed, final vendor bill, etc."
                      className="w-full rounded-xl border border-[#E5D9BF] bg-white px-3 py-2 text-[13px]"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-[#FAF7F2] border-t border-[#EFE4CC] flex flex-wrap items-center justify-between gap-2.5">
              <div className="text-[12px] text-[#5B6474]">
                {selectedTicket.status === "Pending" && !isAdmin
                  ? "Waiting for Admin approval."
                  : selectedTicket.status === "Approved"
                    ? "Next step: Start work when technician begins."
                    : selectedTicket.status === "In Progress"
                      ? "Next step: Mark completed once work finishes."
                      : "Ticket closed."}
              </div>

              <div className="flex items-center gap-2">
                {selectedTicket.status === "Pending" && isAdmin && (
                  <button
                    type="button"
                    disabled={updatingTicketId === selectedTicket.id}
                    onClick={async () => {
                      await handleStatusChange(selectedTicket.id, "Approved", {
                        adminNote: modalAdminNote.trim() || undefined,
                      });
                      setSelectedTicketId(null);
                    }}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#1D4ED8] text-white text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {updatingTicketId === selectedTicket.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Check className="w-4 h-4" />
                    )}
                    <span>Approve Request</span>
                  </button>
                )}

                {selectedTicket.status === "Approved" && (
                  <button
                    type="button"
                    disabled={updatingTicketId === selectedTicket.id}
                    onClick={async () => {
                      await handleStatusChange(selectedTicket.id, "In Progress");
                    }}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#6D28D9] text-white text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {updatingTicketId === selectedTicket.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
                    <span>Start Work</span>
                  </button>
                )}

                {selectedTicket.status === "In Progress" && (
                  <button
                    type="button"
                    disabled={updatingTicketId === selectedTicket.id || compressingCompletion}
                    onClick={async () => {
                      let mergedPhotos: StoredPhoto[] | undefined;
                      if (completionPhotos.length > 0) {
                        const existing =
                          photoCache[selectedTicket.id] ||
                          (await fetchPhotosForTicket(selectedTicket));
                        mergedPhotos = [...existing, ...completionPhotos];
                        setPhotoCache((prev) => ({
                          ...prev,
                          [selectedTicket.id]: mergedPhotos!,
                        }));
                      }
                      await handleStatusChange(selectedTicket.id, "Completed", {
                        completionNote: modalCompletionNote.trim() || undefined,
                        photos: mergedPhotos,
                      });
                      setSelectedTicketId(null);
                    }}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#15803D] text-white text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {updatingTicketId === selectedTicket.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>Mark Completed</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedTicketId(null)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-[#EFE4CC] text-[#0B2A5B] text-[13px] font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {galleryTicket && galleryTicket.photos[galleryTicket.activeIdx] && typeof document !== "undefined" && createPortal(
        <div
          onClick={() => setGalleryTicket(null)}
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl overflow-hidden max-w-2xl w-full shadow-2xl"
          >
            <div className="px-4 py-3 border-b border-[#EFE4CC] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-[#0B2A5B] text-[14px] truncate">
                  {galleryTicket.ticketNo} · {galleryTicket.photos[galleryTicket.activeIdx].name}
                </div>
                <div className="text-[11.5px] text-[#5B6474]">
                  Photo {galleryTicket.activeIdx + 1} of {galleryTicket.photos.length}
                  {galleryTicket.photos[galleryTicket.activeIdx].sizeKb
                    ? ` · ${galleryTicket.photos[galleryTicket.activeIdx].sizeKb} KB (compressed in DB)`
                    : ""}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGalleryTicket(null)}
                className="w-8 h-8 rounded-full bg-[#FAF5EB] text-[#0B2A5B] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#0B1220] flex items-center justify-center max-h-[68vh] overflow-auto">
              <img
                src={galleryTicket.photos[galleryTicket.activeIdx].dataUrl}
                alt={galleryTicket.photos[galleryTicket.activeIdx].name}
                className="max-w-full max-h-[68vh] object-contain"
              />
            </div>
            {galleryTicket.photos.length > 1 && (
              <div className="p-3 bg-[#FAF7F2] border-t border-[#EFE4CC] flex items-center gap-2 overflow-x-auto">
                {galleryTicket.photos.map((ph, idx) => (
                  <button
                    key={ph.id}
                    type="button"
                    onClick={() =>
                      setGalleryTicket((prev) => (prev ? { ...prev, activeIdx: idx } : null))
                    }
                    className={`w-14 h-14 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                      idx === galleryTicket.activeIdx ? "border-[#0B2A5B]" : "border-transparent opacity-75"
                    }`}
                  >
                    <img src={ph.dataUrl} alt={ph.name} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </PageShell>
  );
}

export default function MaintenancePage() {
  return (
    <Suspense fallback={<div className="p-8 text-[#0B2A5B]">Loading maintenance...</div>}>
      <MaintenanceContent />
    </Suspense>
  );
}
