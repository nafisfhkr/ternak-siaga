"use client";

import dynamic from "next/dynamic";

const LocationPickerClient = dynamic(() => import("./LocationPickerClient"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[300px] items-center justify-center rounded-2xl border border-[#DCE2D8] bg-[#F3F5F0] text-sm text-[#7E8B86]">
      Memuat peta…
    </div>
  ),
});

interface LocationPickerProps {
  value: { lat: number; lng: number } | null;
  onChange: (point: { lat: number; lng: number } | null) => void;
}

export function LocationPicker({ value, onChange }: LocationPickerProps) {
  return <LocationPickerClient value={value} onChange={onChange} />;
}
