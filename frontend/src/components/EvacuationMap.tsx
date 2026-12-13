"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import type { LivestockGroup, Shelter } from "@/lib/types";

const EvacuationMapClient = dynamic(() => import("./EvacuationMapClient"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[340px] w-full items-center justify-center rounded-2xl border border-[#EDF0E9] bg-[#F3F5F0] text-sm text-[#7E8B86]">
      Memuat peta OpenStreetMap…
    </div>
  ),
});

interface EvacuationMapProps {
  volcanoName: string;
  volcanoLat: number | null;
  volcanoLng: number | null;
  geometryGeojson?: Record<string, unknown> | null;
  groups: LivestockGroup[];
  shelters: Shelter[];
}

export function EvacuationMap({
  volcanoName,
  volcanoLat,
  volcanoLng,
  geometryGeojson = null,
  groups,
  shelters,
}: EvacuationMapProps) {
  const [viewMode, setViewMode] = useState<"map" | "table">("map");
  const [tileDegraded, setTileDegraded] = useState(false);

  const handleTileError = useCallback(() => {
    setTileDegraded(true);
  }, []);

  return (
    <div aria-label="Peta dan tabel sebaran lokasi">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs leading-relaxed text-[#7E8B86]">
          Base layer OpenStreetMap untuk orientasi posisi; gunakan tabel bila
          tile peta terganggu.
        </p>

        <div
          className="inline-flex rounded-xl bg-[#F3F5F0] p-1"
          role="group"
          aria-label="Pilih tampilan lokasi"
        >
          <button
            type="button"
            aria-pressed={viewMode === "map"}
            onClick={() => setViewMode("map")}
            className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              viewMode === "map"
                ? "bg-[#063B36] text-white"
                : "text-[#5C6B66] hover:text-[#11221E]"
            }`}
          >
            Peta
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "table"}
            onClick={() => setViewMode("table")}
            className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              viewMode === "table"
                ? "bg-[#063B36] text-white"
                : "text-[#5C6B66] hover:text-[#11221E]"
            }`}
          >
            Tabel
          </button>
        </div>
      </div>

      {tileDegraded && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ECD67A] bg-[#FEFBEB] px-4 py-2.5 text-xs text-[#664C00]"
        >
          <span>
            Tile peta OpenStreetMap gagal dimuat. Alur perencanaan tetap dapat
            berjalan melalui tampilan tabel.
          </span>
          {viewMode === "map" && (
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className="font-semibold underline"
            >
              Buka Tabel
            </button>
          )}
        </div>
      )}

      {viewMode === "map" ? (
        <div className="space-y-3">
          <EvacuationMapClient
            volcanoName={volcanoName}
            volcanoLat={volcanoLat}
            volcanoLng={volcanoLng}
            geometryGeojson={geometryGeojson}
            groups={groups}
            shelters={shelters}
            onTileError={handleTileError}
          />
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#7E8B86]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full border-2 border-[#8F1D1D] bg-[#dc2626]" />
              Gunung api referensi
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full border-2 border-[#063B36] bg-[#b4cd52]" />
              Kelompok ternak siap
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full border-2 border-[#664C00] bg-[#FDF4CF]" />
              Kelompok belum siap
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full border-2 border-[#1d4ed8] bg-[#93c5fd]" />
              Shelter terverifikasi
            </span>
          </div>
        </div>
      ) : (
        <div>
          {/* Mobile Stacked Cards (< md) */}
          <div className="space-y-2.5 md:hidden">
            {groups.map((g) => (
              <div
                key={`mg-${g.id}`}
                className="rounded-2xl border border-[#EDF0E9] bg-[#F3F5F0]/50 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap font-mono font-semibold text-[#063B36]">
                    {g.group_code}
                  </span>
                  <span className={`px-pill ${g.is_ready ? "" : "px-pill-stale"}`}>
                    {g.is_ready ? "Siap" : "Belum siap"}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-[#11221E]">
                  {g.name}
                </p>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[#5C6B66] tabular-nums">
                  <span className="whitespace-nowrap font-semibold text-[#11221E]">
                    {g.verified_count} ekor (P{g.priority})
                  </span>
                  <span className="whitespace-nowrap text-[11px] text-[#7E8B86]">
                    {g.lat.toFixed(4)}, {g.lng.toFixed(4)}
                  </span>
                </div>
              </div>
            ))}
            {shelters.map((s) => (
              <div
                key={`ms-${s.id}`}
                className="rounded-2xl border border-[#EDF0E9] bg-[#F3F5F0]/50 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#1d4ed8]">Shelter</span>
                  <span className={`px-pill ${s.is_verified ? "" : "px-pill-stale"}`}>
                    {s.is_verified ? "Terverifikasi" : "Belum terverifikasi"}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-[#11221E]">
                  {s.name}
                </p>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[#5C6B66] tabular-nums">
                  <span className="whitespace-nowrap font-semibold text-[#11221E]">
                    {s.remaining_capacity} ekor
                  </span>
                  <span className="whitespace-nowrap text-[11px] text-[#7E8B86]">
                    {s.lat.toFixed(4)}, {s.lng.toFixed(4)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop & Tablet Table (md+) */}
          <div
            tabIndex={0}
            role="region"
            aria-label="Tabel koordinat kelompok dan shelter"
            className="ap-table-wrap hidden md:block"
          >
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#EDF0E9] text-[11px] font-semibold tracking-wider text-[#7E8B86] uppercase">
                  <th scope="col" className="whitespace-nowrap py-2.5 pr-3 pl-2">Jenis</th>
                  <th scope="col" className="px-3 py-2.5">Nama &amp; Koordinat</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right">Kapasitas</th>
                  <th scope="col" className="whitespace-nowrap py-2.5 pr-2 pl-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF0E9] tabular-nums">
                {groups.map((g) => (
                  <tr key={`g-${g.id}`} className="transition-colors hover:bg-[#F3F5F0]/60">
                    <td className="whitespace-nowrap py-3 pr-3 pl-2 font-mono text-xs font-semibold text-[#063B36]">
                      {g.group_code}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium leading-snug text-[#11221E]">{g.name}</p>
                      <p className="mt-0.5 text-[11px] text-[#7E8B86]">
                        {g.lat.toFixed(4)}, {g.lng.toFixed(4)}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-[#11221E]">
                      {g.verified_count} ekor (P{g.priority})
                    </td>
                    <td className="whitespace-nowrap py-3 pr-2 pl-3">
                      <span className={`px-pill ${g.is_ready ? "" : "px-pill-stale"}`}>
                        {g.is_ready ? "Siap" : "Belum siap"}
                      </span>
                    </td>
                  </tr>
                ))}
                {shelters.map((s) => (
                  <tr key={`s-${s.id}`} className="transition-colors hover:bg-[#F3F5F0]/60">
                    <td className="whitespace-nowrap py-3 pr-3 pl-2 text-xs font-semibold text-[#1d4ed8]">
                      Shelter
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium leading-snug text-[#11221E]">{s.name}</p>
                      <p className="mt-0.5 text-[11px] text-[#7E8B86]">
                        {s.lat.toFixed(4)}, {s.lng.toFixed(4)}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-[#11221E]">
                      {s.remaining_capacity} ekor
                    </td>
                    <td className="whitespace-nowrap py-3 pr-2 pl-3">
                      <span className={`px-pill ${s.is_verified ? "" : "px-pill-stale"}`}>
                        {s.is_verified ? "Terverifikasi" : "Belum terverifikasi"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
