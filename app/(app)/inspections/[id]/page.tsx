"use client";

import React, { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import PropertyInspectionView from "@/components/features/PropertyInspectionView";

function InspectionByIdContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const modeParam = (searchParams.get("mode") || "").toLowerCase();
  const initialMode =
    modeParam === "before"
      ? "Before Event"
      : modeParam === "after"
      ? "After Event"
      : undefined;
  return (
    <PropertyInspectionView
      key={`${params.id}-${initialMode || "default"}`}
      initialBookingId={params.id}
      initialMode={initialMode}
    />
  );
}

export default function InspectionDetailPage() {
  return (
    <Suspense fallback={<div className="p-8 text-[#0B2A5B]">Loading inspection...</div>}>
      <InspectionByIdContent />
    </Suspense>
  );
}

