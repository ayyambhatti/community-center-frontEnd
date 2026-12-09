"use client";

import React, { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Calendar, Download, FileText, Info, Loader2, MapPin, Phone, Printer, ShieldCheck, User } from "lucide-react";
import { useDashboard } from "@/lib/context/DashboardContext";
import PageShell from "@/components/common/PageShell";
import { countBookingDays, formatBookingCode, formatShortDate, getBookingBalance } from "@/lib/utils/bookings";

export type DocumentType = "invoice" | "payment" | "deposit" | "refund";

interface InvoicesReceiptsViewProps {
  initialBookingId?: string;
  initialType?: DocumentType;
}

const DOC_TYPES: Array<{ id: DocumentType; label: string; heading: string; prefix: string }> = [
  { id: "invoice", label: "Booking Invoice", heading: "INVOICE", prefix: "INV-2026-" },
  { id: "payment", label: "Payment Receipt", heading: "PAYMENT RECEIPT", prefix: "REC-2026-" },
  { id: "deposit", label: "Deposit Receipt", heading: "DEPOSIT RECEIPT", prefix: "DEP-2026-" },
  { id: "refund", label: "Refund Receipt", heading: "REFUND RECEIPT", prefix: "REF-2026-" },
];

const emptySubscribe = () => () => {};
function getSystemDateLabel(): string {
  return new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function InvoicesReceiptsView({
  initialBookingId,
  initialType = "invoice",
}: InvoicesReceiptsViewProps) {
  const { bookings, applicants, payments, refunds, systemSettings } = useDashboard();
  const systemDateLabel = useSyncExternalStore(
    emptySubscribe,
    getSystemDateLabel,
    () => ""
  );

  const [docType, setDocType] = useState<DocumentType>(initialType);
  const [selectedBookingNo, setSelectedBookingNo] = useState<string>(() => {
    if (initialBookingId) {
      const found = bookings.find(
        (b) => b.receiptNo === initialBookingId || b.id === initialBookingId
      );
      return found ? found.receiptNo : initialBookingId;
    }
    return bookings[0]?.receiptNo || "";
  });
  const invoiceRef = useRef<HTMLDivElement>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  const booking = useMemo(() => {
    if (initialBookingId && selectedBookingNo === initialBookingId) {
      return bookings.find(
        (b) => b.receiptNo === initialBookingId || b.id === initialBookingId
      );
    }
    return bookings.find((b) => b.receiptNo === selectedBookingNo) || bookings[0];
  }, [bookings, selectedBookingNo, initialBookingId]);

  const customer = useMemo(
    () => applicants.find((a) => a.id === booking?.applicantId),
    [applicants, booking]
  );

  const bookingPayments = useMemo(
    () =>
      booking
        ? payments.filter(
            (p) => p.bookingReceiptNo === booking.receiptNo || p.bookingId === booking.id
          )
        : [],
    [payments, booking]
  );

  const relatedRefund = useMemo(
    () => (booking ? refunds.find((r) => r.bookingReceiptNo === booking.receiptNo) : undefined),
    [refunds, booking]
  );

  const activeDocMeta = DOC_TYPES.find((d) => d.id === docType) || DOC_TYPES[0];

  if (!booking) {
    return (
      <PageShell hideHeader>
        <div className="bg-white rounded-2xl border border-[#EFE4CC] p-8 max-w-lg mx-auto text-center space-y-3">
          <h2 className="text-[18px] font-bold text-[#0B2A5B]">Booking not found</h2>
          <p className="text-[13.5px] text-[#475569]">
            {initialBookingId
              ? `Booking #${initialBookingId} could not be found to generate an invoice.`
              : "No bookings found to generate an invoice."}
          </p>
        </div>
      </PageShell>
    );
  }

  const days = countBookingDays(booking.dateISO, booking.endDateISO);
  const elecRate = booking.electricityRatePerUnit ?? systemSettings.electricityRatePerUnit ?? 15;

  // Electricity charges (billed in recoverable amount at closure, NOT deducted from deposit)
  const hasMeter =
    booking.meterOpeningUnit !== undefined &&
    booking.meterClosingUnit !== undefined &&
    !booking.electricityWaived;
  const meterUnitsDiff = hasMeter
    ? Math.max(0, Number(booking.meterClosingUnit) - Number(booking.meterOpeningUnit))
    : 0;
  const electricityCharge = hasMeter ? Math.round(meterUnitsDiff * elecRate) : 0;

  // Damage & other physical deductions against security deposit
  const otherDeductionItems = (relatedRefund?.deductionItems || []).filter(
    (d) => !d.item.toLowerCase().includes("electricity")
  );
  const otherDeductionsTotal =
    otherDeductionItems.length > 0
      ? otherDeductionItems.reduce((s, d) => s + Number(d.amount || 0), 0)
      : Math.max(0, relatedRefund?.deductionAmount || 0);

  const totalBilled = booking.isFreeUse
    ? 0
    : booking.rent + booking.deposit + electricityCharge;
  const balanceDue = Math.max(0, totalBilled - booking.paid);

  const centreName = systemSettings.centreName || "Haji Mohamed Yunus Valibhoy Community Centre";
  const centreLocation = systemSettings.centreLocation || "Dhari, Gujarat, India";
  const centrePhone = systemSettings.centrePhone?.trim();

  const fileCode = `${activeDocMeta.prefix}${booking.receiptNo.padStart(4, "0")}`;

  const waitForImagesReady = async (root: HTMLElement) => {
    const imgs = Array.from(root.querySelectorAll("img"));
    await Promise.all(
      imgs.map(async (img) => {
        if (!img.complete || img.naturalWidth === 0) {
          await new Promise<void>((resolve) => {
            const done = () => resolve();
            img.addEventListener("load", done, { once: true });
            img.addEventListener("error", done, { once: true });
            setTimeout(done, 1500);
          });
        }
        if (typeof img.decode === "function") {
          try {
            await img.decode();
          } catch {
            // Ignore decode failures on non-critical images
          }
        }
      })
    );
  };

  const handleDownloadPdf = async () => {
    const node = invoiceRef.current;
    if (!node || isGeneratingPdf) {
      if (!node) window.print();
      return;
    }

    setIsGeneratingPdf(true);
    setPdfNotice(null);

    try {
      if (typeof document !== "undefined" && document.fonts?.ready) {
        await document.fonts.ready;
      }
      await waitForImagesReady(node);

      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import("html2canvas-pro"),
        import("jspdf"),
      ]);

      const canvas = await html2canvas(node, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#FFFFFF",
        logging: false,
        windowWidth: 1024,
        scrollX: 0,
        scrollY: 0,
        onclone: (clonedDoc) => {
          const clonedNode = clonedDoc.getElementById("printable-invoice");
          if (clonedNode) {
            clonedNode.style.width = "794px";
            clonedNode.style.maxWidth = "794px";
            clonedNode.style.margin = "0";
            clonedNode.style.boxShadow = "none";
          }
        },
      });

      const imgData = canvas.toDataURL("image/jpeg", 0.96);
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 5;
      const maxWidth = pageWidth - margin * 2;
      const maxHeight = pageHeight - margin * 2;

      const imgRatio = canvas.width / canvas.height;
      let renderWidth = maxWidth;
      let renderHeight = renderWidth / imgRatio;
      if (renderHeight > maxHeight) {
        renderHeight = maxHeight;
        renderWidth = renderHeight * imgRatio;
      }
      const offsetX = (pageWidth - renderWidth) / 2;
      const offsetY = margin;

      pdf.addImage(imgData, "JPEG", offsetX, offsetY, renderWidth, renderHeight, undefined, "FAST");

      const fileName = `${fileCode}.pdf`;
      const pdfBlob = pdf.output("blob");
      const isIOS =
        typeof navigator !== "undefined" &&
        /iPad|iPhone|iPod/.test(navigator.userAgent);
      const isAndroid =
        typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
      const isStandalone =
        typeof window !== "undefined" &&
        (window.matchMedia?.("(display-mode: standalone)").matches ||
          Boolean((window.navigator as unknown as { standalone?: boolean }).standalone));

      // On mobile / installed PWA ("app"), use the native OS Share/Save sheet if file sharing is available
      if (isIOS || isAndroid || isStandalone) {
        try {
          const pdfFile = new File([pdfBlob], fileName, { type: "application/pdf" });
          if (
            typeof navigator !== "undefined" &&
            typeof navigator.canShare === "function" &&
            navigator.canShare({ files: [pdfFile] })
          ) {
            await navigator.share({
              files: [pdfFile],
              title: fileName,
            });
            return;
          }
        } catch (shareErr) {
          if (shareErr instanceof Error && shareErr.name === "AbortError") {
            return;
          }
          // Fall through to standard download fallback
        }
      }

      const blobUrl = URL.createObjectURL(pdfBlob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = fileName;
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      if (isIOS && isStandalone) {
        // Standalone iOS webviews may preview inline when download attribute is ignored
        window.open(blobUrl, "_blank", "noopener");
      }

      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch {
      setPdfNotice("Could not build PDF automatically — opening print dialog instead.");
      handlePrint();
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handlePrint = () => {
    const isIOS =
      typeof navigator !== "undefined" && /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isStandalone =
      typeof window !== "undefined" &&
      (window.matchMedia?.("(display-mode: standalone)").matches ||
        Boolean((window.navigator as unknown as { standalone?: boolean }).standalone));

    const node = invoiceRef.current;
    // Hidden 0x0 iframes are ignored by iOS Safari / standalone PWA; print main document directly
    if (!node || isIOS || isStandalone) {
      window.print();
      return;
    }

    // Print via an isolated hidden iframe so browser extension overlays (e.g. Apollo) never appear on the PDF
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      window.print();
      return;
    }

    const headStyles = Array.from(
      document.querySelectorAll('link[rel="stylesheet"], style')
    )
      .map((el) => el.outerHTML)
      .join("\n");

    doc.open();
    doc.write(`<!doctype html>
<html class="${document.documentElement.className}">
  <head>
    <meta charset="utf-8" />
    <base href="${window.location.origin}/" />
    <title>${fileCode}</title>
    ${headStyles}
    <style>
      @page { size: A4 portrait; margin: 3.5mm 5mm; }
      html, body { background: #FFFFFF !important; margin: 0 !important; padding: 0 !important; }
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      @media print {
        #printable-invoice { border: none !important; border-radius: 0 !important; }
      }
    </style>
  </head>
  <body class="${document.body.className}" style="background:#FFFFFF !important;">
    ${node.outerHTML}
  </body>
</html>`);
    doc.close();

    let printed = false;
    const triggerPrint = () => {
      if (printed) return;
      printed = true;
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 1000);
      }
    };

    const runWhenReady = () => {
      const imgs = Array.from(doc.images);
      if (imgs.length === 0) {
        setTimeout(triggerPrint, 150);
        return;
      }
      let loaded = 0;
      const done = () => {
        loaded++;
        if (loaded >= imgs.length) {
          setTimeout(triggerPrint, 150);
        }
      };
      imgs.forEach((img) => {
        if (img.complete && img.naturalWidth !== 0) {
          done();
        } else {
          img.onload = done;
          img.onerror = done;
        }
      });
      setTimeout(triggerPrint, 1200);
    };

    iframe.onload = () => setTimeout(runWhenReady, 100);
    setTimeout(runWhenReady, 600);
  };

  return (
    <PageShell hideHeader>
      <div className="space-y-4">
        <div className="no-print">
          <div className="text-[12px] font-medium text-[#5B6474]">
            Finance · Invoice &amp; receipt generator
          </div>
          <h1 style={{ color: "#0B2A5B", fontSize: "23px", fontWeight: 700 }}>
            Invoices &amp; Receipts
          </h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT 4 COLS — DOCUMENT TYPE + BOOKING PICKER + ACTIONS */}
          <aside className="no-print lg:col-span-4 space-y-4">
            <div className="bg-white rounded-2xl border border-[#EFE4CC] p-4 space-y-2.5">
              <h2 className="font-bold text-[#0B2A5B] text-[15px] mb-1">Document Type</h2>
              {DOC_TYPES.map((dt) => {
                const active = docType === dt.id;
                return (
                  <button
                    key={dt.id}
                    type="button"
                    onClick={() => setDocType(dt.id)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13.5px] font-bold border flex items-center gap-2.5 cursor-pointer transition-all ${
                      active
                        ? "bg-[#FEF5DD] border-[#E2B544] text-[#0B2A5B]"
                        : "bg-white border-[#EFE4CC] text-[#14213D] hover:border-[#E2B544]/60"
                    }`}
                  >
                    <FileText className="w-4 h-4 text-[#0B2A5B] shrink-0" />
                    <span>{dt.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="bg-white rounded-2xl border border-[#EFE4CC] p-4 space-y-3">
              <div>
                <label className="block font-bold text-[#0B2A5B] text-[14px] mb-2">
                  Booking
                </label>
                <select
                  aria-label="Select booking for document"
                  value={selectedBookingNo}
                  onChange={(e) => setSelectedBookingNo(e.target.value)}
                  style={{ minHeight: "44px" }}
                  className="w-full rounded-xl border border-[#E5D9BF] bg-[#FAF7F2] px-3 text-[13px] font-semibold text-[#0B2A5B]"
                >
                  {bookings.map((b) => (
                    <option key={b.id} value={b.receiptNo}>
                      {formatBookingCode(b.receiptNo)} · {b.applicantName}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                disabled={isGeneratingPdf}
                onClick={() => void handleDownloadPdf()}
                style={{
                  minHeight: "44px",
                  background: "linear-gradient(135deg, #071E47 0%, #0B2A5B 100%)",
                  color: "#FFFFFF",
                  borderRadius: "12px",
                  opacity: isGeneratingPdf ? 0.75 : 1,
                }}
                className="interactive-btn w-full text-[13.5px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-wait"
              >
                {isGeneratingPdf ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Preparing PDF...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Download PDF</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handlePrint}
                style={{ minHeight: "42px" }}
                className="interactive-btn w-full rounded-xl bg-white border border-[#0B2A5B]/30 text-[#0B2A5B] text-[13.5px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print</span>
              </button>

              {pdfNotice && (
                <p className="text-[11.5px] font-semibold text-[#8A6510] bg-[#FAF5EB] border border-[#EFE4CC] rounded-xl px-3 py-2">
                  {pdfNotice}
                </p>
              )}
            </div>
          </aside>

          {/* RIGHT 8 COLS — A4 PRINTABLE DOCUMENT PREVIEW */}
          <div className="lg:col-span-8">
            <div
              id="printable-invoice"
              ref={invoiceRef}
              className="bg-white rounded-[18px] border border-[#DCE4EE] shadow-md overflow-hidden print:shadow-none print:border print:border-[#CBD5E1] print:rounded-xl"
              style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}
            >
              {/* TOP LETTERHEAD WITH PROPERTY PHOTO & WAVE ACCENT */}
              <div className="relative bg-[#F8FAFD] px-5 sm:px-9 pt-5 pb-9 print:px-6 print:pt-3.5 print:pb-7 overflow-hidden">
                {/* Right-aligned Property Photo with soft left feathering */}
                <div
                  className="absolute inset-y-0 right-0 w-[48%] sm:w-[45%] print:w-[45%] pointer-events-none select-none z-0 overflow-hidden"
                  aria-hidden="true"
                >
                  <img
                    src="/property-photo.jpg"
                    alt="Valibhoy Community Centre property"
                    loading="eager"
                    decoding="sync"
                    className="w-full h-full object-cover object-[center_28%] opacity-95"
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        "linear-gradient(90deg, #F8FAFD 0%, rgba(248, 250, 253, 0.9) 18%, rgba(248, 250, 253, 0.42) 45%, rgba(248, 250, 253, 0.04) 80%, rgba(248, 250, 253, 0) 100%)",
                    }}
                  />
                </div>

                <div className="flex items-center gap-3.5 relative z-20 max-w-[74%] sm:max-w-[64%] print:max-w-[64%]">
                  <img
                    src="/logo.png"
                    alt="Valibhoy Community Centre logo"
                    width={68}
                    height={68}
                    loading="eager"
                    decoding="sync"
                    className="rounded-full object-contain border-2 border-[#C9971C] bg-white p-0.5 shrink-0 shadow-xs w-14 h-14 sm:w-16 sm:h-16 print:w-14 print:h-14"
                  />
                  <div className="min-w-0">
                    <h2 className="text-[15px] sm:text-[18.5px] font-extrabold text-[#0B2A5B] leading-tight">
                      {centreName}
                    </h2>
                    <p lang="gu" className="notranslate text-[12px] sm:text-[13.5px] font-bold text-[#15803D] mt-0.5">
                      હાજી મોહમ્મદ યુનુસ વલીભોય કોમ્યુનિટી સેન્ટર
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] sm:text-[12px] text-[#475569] mt-1 font-medium">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#0B2A5B] shrink-0" />
                        {centreLocation}
                      </span>
                      {centrePhone && (
                        <span className="notranslate inline-flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-[#0B2A5B] shrink-0" />
                          {centrePhone}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Top Curved Wave SVG (Green + Navy) */}
                <svg
                  viewBox="0 0 800 38"
                  preserveAspectRatio="none"
                  className="absolute bottom-0 left-0 w-full h-7 pointer-events-none z-10"
                >
                  <path
                    d="M0,12 C220,38 520,-6 800,20 L800,38 L0,38 Z"
                    fill="#74B72E"
                    fillOpacity="0.92"
                  />
                  <path
                    d="M0,20 C260,42 540,4 800,26 L800,38 L0,38 Z"
                    fill="#0B2A5B"
                  />
                  <path
                    d="M0,29 C280,44 560,14 800,32 L800,38 L0,38 Z"
                    fill="#FFFFFF"
                  />
                </svg>
              </div>

              <div className="px-6 sm:px-9 py-5 space-y-5 print:px-6 print:py-2.5 print:space-y-2.5">
                {/* INVOICE / RECEIPT PILL TITLE + META */}
                <div className="space-y-2 print:space-y-1">
                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-[1.5px] bg-[#CBD5E1]" />
                    <span className="px-6 py-1.5 print:py-1 rounded-full bg-[#0B2A5B] text-white text-[15px] print:text-[13.5px] font-extrabold tracking-wider shadow-xs">
                      {activeDocMeta.heading}
                    </span>
                    <div className="flex-1 h-[1.5px] bg-[#CBD5E1]" />
                  </div>
                  <div className="flex justify-end">
                    <div className="text-right text-[12px] print:text-[11px] text-[#334155]">
                      <div className="notranslate font-extrabold text-[#0B2A5B] text-[13px] print:text-[12px]">
                        No. {activeDocMeta.prefix}
                        {booking.receiptNo.padStart(4, "0")}
                      </div>
                      <div>
                        Date:{" "}
                        {(() => {
                          const raw = booking.createdAtLabel?.split(",")[0]?.trim() || "";
                          const isRelative =
                            !raw ||
                            raw.toLowerCase() === "just now" ||
                            raw.toLowerCase() === "today";
                          return isRelative ? systemDateLabel || "—" : raw;
                        })()}
                      </div>
                    </div>
                  </div>
                </div>

                {/* BILLED TO & BOOKING CARDS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3.5 print:gap-2.5 text-[13px] print:text-[12px]">
                  <div className="rounded-xl bg-[#F0F6FC] border border-[#DCE8F5] p-3.5 print:p-2.5 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-full bg-[#0B2A5B] text-white flex items-center justify-center shrink-0 mt-0.5">
                      <User className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#475569]">
                        {docType === "refund"
                          ? "Refunded To"
                          : docType === "invoice"
                            ? "Billed To"
                            : "Received From"}
                      </div>
                      <div className="font-extrabold text-[#0B2A5B] text-[14.5px] mt-0.5">
                        {booking.applicantName}
                      </div>
                      <div className="text-[#475569] text-[12px]">
                        {customer?.address || centreLocation}
                      </div>
                      {booking.phone && (
                        <div className="notranslate text-[#475569] text-[12px]">
                          {booking.phone}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#F0F6FC] border border-[#DCE8F5] p-3.5 print:p-2.5 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-full bg-[#0B2A5B] text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#475569]">
                        Booking
                      </div>
                      <div className="font-extrabold text-[#0B2A5B] text-[14px] mt-0.5">
                        <span className="notranslate">{formatBookingCode(booking.receiptNo)}</span> ·{" "}
                        {booking.eventTitle}
                      </div>
                      <div className="text-[#475569] text-[12px]">
                        {booking.hall} {booking.isAC ? "(A.C.)" : ""} · {booking.dateLabel}
                      </div>
                      <div className="text-[#475569] text-[12px]">{booking.timing}</div>
                    </div>
                  </div>
                </div>

                {/* LINE ITEMS TABLE */}
                <div className="border border-[#CBD5E1] rounded-xl overflow-hidden">
                  <div className="bg-[#0B2A5B] text-white px-4 py-2.5 print:py-1.5 flex justify-between text-[13.5px] print:text-[12.5px] font-bold">
                    <span>Description</span>
                    <span>Amount</span>
                  </div>

                  {docType === "invoice" && (
                    <div className="divide-y divide-[#E2E8F0] text-[13.5px] print:text-[12px]">
                      <div className="px-4 py-3 print:py-1.5 flex justify-between items-start gap-4">
                        <div>
                          <div className="font-bold text-[#0B2A5B]">
                            Hall Rent – {booking.hall} {booking.isAC ? "(A.C.)" : ""}
                          </div>
                          <div className="text-[12px] text-[#5B6474]">
                            {days} {days === 1 ? "day" : "days"} · {booking.eventTitle}
                          </div>
                          {booking.daySchedule && booking.daySchedule.length > 1 && (
                            <div className="text-[11px] text-[#5B6474] mt-0.5 space-y-0.5">
                              {booking.daySchedule.map((d, idx) => (
                                <div key={d.dateISO}>
                                  Day {idx + 1} ({formatShortDate(d.dateISO)}): {d.hall} ·{" "}
                                  {d.isAC ? "With A.C." : "Non-A.C."}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        <span className="notranslate font-bold text-[#0B2A5B]">
                          {booking.isFreeUse
                            ? "₹0 (Free)"
                            : `₹${booking.rent.toLocaleString("en-IN")}`}
                        </span>
                      </div>

                      <div className="px-4 py-3 print:py-1.5 flex justify-between items-start gap-4">
                        <div>
                          <div className="font-bold text-[#0B2A5B]">Security Deposit</div>
                          <div className="text-[12px] text-[#5B6474]">
                            Refundable after post-event inspection
                          </div>
                        </div>
                        <span className="notranslate font-bold text-[#0B2A5B]">
                          ₹{booking.deposit.toLocaleString("en-IN")}
                        </span>
                      </div>

                      {electricityCharge > 0 && (
                        <div className="px-4 py-3 print:py-1.5 flex justify-between items-start gap-4">
                          <div>
                            <div className="font-bold text-[#0B2A5B]">Electricity Charges</div>
                            <div className="text-[12px] text-[#5B6474]">
                              {meterUnitsDiff} units @ ₹{elecRate}/unit ({booking.meterOpeningUnit} → {booking.meterClosingUnit})
                            </div>
                          </div>
                          <span className="notranslate font-bold text-[#0B2A5B]">
                            ₹{electricityCharge.toLocaleString("en-IN")}
                          </span>
                        </div>
                      )}

                      <div className="divide-y divide-[#E2E8F0]">
                        <div className="px-4 py-2.5 bg-[#F1F5F9] flex justify-between text-[#0B2A5B] font-bold">
                          <span>Total</span>
                          <span className="notranslate">
                            ₹{totalBilled.toLocaleString("en-IN")}
                          </span>
                        </div>
                        <div className="px-4 py-2.5 bg-[#F8FAFC] flex justify-between text-[#15803D] font-bold">
                          <span>Paid</span>
                          <span className="notranslate">
                            − ₹{booking.paid.toLocaleString("en-IN")}
                          </span>
                        </div>
                        <div
                          className={`px-4 py-3 flex justify-between font-extrabold text-[15.5px] ${
                            balanceDue === 0
                              ? "bg-[#E6F4EA] text-[#136F35]"
                              : "bg-[#FEF2F2] text-[#C62828]"
                          }`}
                        >
                          <span>Balance Due</span>
                          <span className="notranslate">
                            ₹{balanceDue.toLocaleString("en-IN")}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {docType === "payment" && (
                    <div className="divide-y divide-[#E2E8F0] text-[13.5px]">
                      {bookingPayments.length === 0 ? (
                        <div className="px-4 py-5 text-[#5B6474] text-center">
                          No payment receipts recorded for this booking yet.
                        </div>
                      ) : (
                        bookingPayments.map((p) => (
                          <div
                            key={p.id}
                            className="px-4 py-3 flex justify-between items-start gap-4"
                          >
                            <div>
                              <div className="font-bold text-[#0B2A5B]">
                                {p.type} · <span className="notranslate">{p.receiptNo}</span>
                              </div>
                              <div className="text-[12px] text-[#5B6474]">
                                {p.dateLabel} · Mode: {p.mode}
                                {p.reference ? ` · Ref: ${p.reference}` : ""}
                              </div>
                            </div>
                            <span className="notranslate font-bold text-[#15803D]">
                              ₹{p.amount.toLocaleString("en-IN")}
                            </span>
                          </div>
                        ))
                      )}
                      <div className="px-4 py-3 bg-[#E6F4EA] flex justify-between font-extrabold text-[#136F35] text-[15px]">
                        <span>Total Received</span>
                        <span className="notranslate">
                          ₹{booking.paid.toLocaleString("en-IN")}
                        </span>
                      </div>
                    </div>
                  )}

                  {docType === "deposit" && (
                    <div className="divide-y divide-[#E2E8F0] text-[13.5px]">
                      <div className="px-4 py-3.5 flex justify-between items-start gap-4">
                        <div>
                          <div className="font-bold text-[#0B2A5B]">
                            Refundable Security Deposit Held
                          </div>
                          <div className="text-[12px] text-[#5B6474]">
                            Held against Hall Check &amp; electricity meter for {booking.dateLabel}
                          </div>
                        </div>
                        <span className="notranslate font-bold text-[#0B2A5B]">
                          ₹{booking.deposit.toLocaleString("en-IN")}
                        </span>
                      </div>
                      <div className="px-4 py-3 bg-[#F1F5F9] flex justify-between font-extrabold text-[#0B2A5B]">
                        <span>Deposit Status</span>
                        <span>{booking.depositStatus || "Held"}</span>
                      </div>
                    </div>
                  )}

                  {docType === "refund" && (
                    <div className="divide-y divide-[#E2E8F0] text-[13.5px]">
                      {(() => {
                        const held = relatedRefund?.heldAmount ?? booking.deposit;
                        const ded = relatedRefund?.deductionAmount ?? 0;
                        const net = Math.max(0, held - ded);
                        return (
                          <>
                            <div className="px-4 py-3 flex justify-between">
                              <span className="font-bold text-[#0B2A5B]">
                                Security Deposit Held
                              </span>
                              <span className="notranslate font-bold text-[#0B2A5B]">
                                ₹{held.toLocaleString("en-IN")}
                              </span>
                            </div>
                            {electricityCharge > 0 && (
                              <div className="px-4 py-3 flex justify-between">
                                <div>
                                  <div className="font-bold text-[#0B2A5B]">
                                    Less: Electricity Charges
                                  </div>
                                  <div className="text-[12px] text-[#5B6474]">
                                    {hasMeter
                                      ? `Units Difference: ${meterUnitsDiff} × ₹${elecRate} per unit`
                                      : "Post-event meter reading"}
                                  </div>
                                </div>
                                <span className="notranslate font-bold text-[#C62828]">
                                  − ₹{electricityCharge.toLocaleString("en-IN")}
                                </span>
                              </div>
                            )}
                            <div className="px-4 py-3 flex justify-between">
                              <div>
                                <div className="font-bold text-[#0B2A5B]">
                                  Less: Damage / Other Deductions
                                </div>
                                <div className="text-[12px] text-[#5B6474]">
                                  {relatedRefund?.deductionNote || "Zero damage"}
                                </div>
                              </div>
                              <span className="notranslate font-bold text-[#C62828]">
                                − ₹{Math.max(0, ded - electricityCharge).toLocaleString("en-IN")}
                              </span>
                            </div>
                            <div className="px-4 py-3 bg-[#E6F4EA] flex justify-between font-extrabold text-[#136F35] text-[15px]">
                              <span>
                                Net Refund ({relatedRefund?.refundMode || "Cash / UPI"})
                              </span>
                              <span className="notranslate">₹{net.toLocaleString("en-IN")}</span>
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  )}
                </div>

                {/* POST-EVENT DEPOSIT SETTLEMENT (shown on Booking Invoice when damage deductions exist) */}
                {docType === "invoice" && otherDeductionsTotal > 0 && (
                  <div className="rounded-xl border border-[#CBD5E1] overflow-hidden break-inside-avoid text-[12.5px]">
                    <div className="bg-[#0B2A5B] text-white px-4 py-1.5 flex items-center justify-between font-bold">
                      <span>Post-Event Deposit Settlement</span>
                      <span className="notranslate">
                        Held: ₹{booking.deposit.toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div className="bg-[#FFFDF8] divide-y divide-[#E2E8F0]">
                      <div className="px-4 py-2 flex justify-between gap-3">
                        <span className="text-[#334155]">
                          Less: Damage Deductions (
                          {otherDeductionItems.length > 0
                            ? otherDeductionItems.map((d) => d.item).join(", ")
                            : relatedRefund?.deductionNote || "Inspection damages"}
                          )
                        </span>
                        <span className="notranslate font-bold text-[#C62828]">
                          − ₹{otherDeductionsTotal.toLocaleString("en-IN")}
                        </span>
                      </div>
                      <div className="px-4 py-2 bg-[#E6F4EA] flex justify-between font-extrabold text-[#136F35]">
                        <span>Net Deposit Refundable</span>
                        <span className="notranslate">
                          ₹{Math.max(0, booking.deposit - otherDeductionsTotal).toLocaleString("en-IN")}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* SECURITY DEPOSIT DETAILS POLICY CARD */}
                {(docType === "invoice" || docType === "deposit") && (
                  <div className="rounded-xl border border-[#CBD5E1] overflow-hidden break-inside-avoid">
                    <div className="bg-[#0B2A5B] text-white px-4 py-2 print:py-1.5 flex items-center gap-2 text-[13px] print:text-[12px] font-bold">
                      <ShieldCheck className="w-4 h-4 text-[#74B72E]" />
                      <span>Security Deposit Details</span>
                    </div>
                    <div className="bg-[#FAF8F3] px-4 py-3 print:py-1.5 flex flex-col sm:flex-row print:flex-row sm:items-center print:items-center justify-between gap-4 print:gap-3">
                      <div className="text-[12px] text-[#1E293B] space-y-1 flex-1">
                        <div className="font-semibold text-[#0B2A5B]">
                          The security deposit is subject to deduction based on:
                        </div>
                        <ol className="list-decimal list-inside space-y-0.5 text-[#334155]">
                          <li>Any Damages to Property / Equipment</li>
                          <li>Any Other Inspection Deductions (if applicable)</li>
                        </ol>
                        <p className="text-[11px] text-[#475569] mt-0.5 font-medium">
                          * Electricity consumption (₹{elecRate}/unit) is added to total recoverable charges at booking closure, not deducted from security deposit.
                        </p>
                      </div>
                      <div className="sm:border-l sm:border-[#CBD5E1] sm:pl-5 text-left sm:text-center shrink-0">
                        <div className="text-[11.5px] font-semibold text-[#475569]">
                          Deposit Amount
                        </div>
                        <div className="notranslate text-[20px] font-extrabold text-[#0B2A5B]">
                          ₹{booking.deposit.toLocaleString("en-IN")}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* IMPORTANT NOTE + OFFICIAL STAMP */}
                <div className="flex flex-col sm:flex-row print:flex-row items-stretch sm:items-end print:items-center justify-between gap-5 print:gap-3 pt-1 print:pt-0 break-inside-avoid">
                  <div className="flex-1 rounded-xl bg-[#F0F6FC] border border-[#DCE8F5] p-3.5 print:p-2.5 flex items-start gap-3">
                    <div className="w-7 h-7 rounded-full bg-[#0B2A5B] text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Info className="w-4 h-4" />
                    </div>
                    <div className="text-[11.5px] text-[#1E293B] space-y-1">
                      <div className="font-extrabold text-[#0B2A5B] text-[12.5px]">
                        Important Note:
                      </div>
                      <ul className="list-disc list-inside space-y-0.5 text-[#334155]">
                        <li>
                          This is a system generated invoice. Kindly ensure to receive the physical
                          copy from the Community Centre.
                        </li>
                        <li>
                          Security deposit will be refunded after the event, subject to deduction as
                          mentioned above.
                        </li>
                        <li>
                          Thank you for choosing our Community Centre. Serving Humanity.
                        </li>
                      </ul>
                    </div>
                  </div>

                  {/* Official Circular Stamp + Authorised Signatory */}
                  <div className="flex flex-col items-center shrink-0">
                    <svg
                      viewBox="0 0 120 120"
                      className="w-24 h-24 print:w-20 print:h-20 text-[#1E3A8A]"
                      aria-label="Official Community Centre Stamp"
                    >
                      <circle
                        cx="60"
                        cy="60"
                        r="54"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                      />
                      <circle
                        cx="60"
                        cy="60"
                        r="34"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                      />
                      <defs>
                        <path
                          id="stampTopArc"
                          d="M 18,60 A 42,42 0 1,1 102,60"
                        />
                        <path
                          id="stampBottomArc"
                          d="M 102,60 A 42,42 0 1,1 18,60"
                        />
                      </defs>
                      <text
                        className="notranslate"
                        fill="currentColor"
                        fontSize="7.8"
                        fontWeight="700"
                        letterSpacing="0.6"
                      >
                        <textPath href="#stampTopArc" startOffset="50%" textAnchor="middle">
                          Haji Mohamed Yunus Valibhoy
                        </textPath>
                      </text>
                      <text
                        fill="currentColor"
                        fontSize="7.8"
                        fontWeight="700"
                        letterSpacing="0.8"
                      >
                        <textPath href="#stampBottomArc" startOffset="50%" textAnchor="middle">
                          ★ Community Centre ★
                        </textPath>
                      </text>
                      <text
                        x="60"
                        y="57"
                        textAnchor="middle"
                        fill="currentColor"
                        fontSize="9"
                        fontWeight="800"
                      >
                        Dhari,
                      </text>
                      <text
                        x="60"
                        y="69"
                        textAnchor="middle"
                        fill="currentColor"
                        fontSize="9"
                        fontWeight="800"
                      >
                        Gujarat
                      </text>
                    </svg>
                    <div className="text-[12px] font-bold text-[#0B2A5B] mt-1 border-t border-[#94A3B8] pt-1 px-3">
                      Authorised Signatory
                    </div>
                  </div>
                </div>
              </div>

              {/* BOTTOM WAVE FOOTER */}
              <div className="relative bg-[#0B2A5B] text-white px-6 sm:px-9 pt-6 pb-4 print:px-6 print:pt-4 print:pb-2.5 mt-2 print:mt-0">
                <svg
                  viewBox="0 0 800 30"
                  preserveAspectRatio="none"
                  className="absolute top-0 left-0 w-full h-6 pointer-events-none"
                >
                  <path
                    d="M0,0 L800,0 L800,14 C560,28 280,-2 0,18 Z"
                    fill="#FFFFFF"
                  />
                  <path
                    d="M0,18 C280,-2 560,28 800,14 L800,22 C560,34 280,6 0,24 Z"
                    fill="#74B72E"
                  />
                </svg>
                <div className="relative z-10 flex items-center justify-between pt-1">
                  <span className="italic font-semibold text-[15px] tracking-wide text-[#F8FAFC]">
                    Serving Humanity...
                  </span>
                  <span className="text-[11px] text-white/75 hidden sm:inline">
                    {centreName}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
