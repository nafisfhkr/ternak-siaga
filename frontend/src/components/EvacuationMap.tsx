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
    <section className="px-card p-6" aria-label="Peta dan tabel sebaran lokasi">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#11221E]">
            Sebaran Kelompok Ternak &amp; Kandang Pengungsian
          </h2>
          <p className="text-xs text-[#7E8B86]">
            Base layer OpenStreetMap untuk orientasi posisi; gunakan fallback
            tabel bila tile peta terganggu.
          </p>
        </div>

        <div className="px-toggle" role="group" aria-label="Pilih tampilan lokasi">
          <button
            type="button"
            aria-pressed={viewMode === "map"}
            onClick={() => setViewMode("map")}
          >
            Peta
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "table"}
            onClick={() => setViewMode("table")}
          >
            Tabel Fallback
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
        <div className="overflow-x-auto rounded-2xl border border-[#EDF0E9] bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EDF0E9] bg-[#F3F5F0] text-xs text-[#063B36] uppercase">
                <th scope="col" className="px-4 py-3 font-semibold">Jenis</th>
                <th scope="col" className="px-4 py-3 font-semibold">Nama</th>
                <th scope="col" className="px-4 py-3 font-semibold">Kapasitas / Jumlah</th>
                <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                <th scope="col" className="px-4 py-3 font-semibold">Koordinat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF0E9] tabular-nums">
              {groups.map((g) => (
                <tr key={`g-${g.id}`}>
                  <td className="px-4 py-2.5 text-xs font-semibold text-[#063B36]">
                    Kelompok ({g.group_code})
                  </td>
                  <td className="px-4 py-2.5 font-medium text-[#11221E]">{g.name}</td>
                  <td className="px-4 py-2.5">{g.verified_count} ekor (P{g.priority})</td>
                  <td className="px-4 py-2.5">
                    <span className={`px-pill ${g.is_ready ? "" : "px-pill-stale"}`}>
                      {g.is_ready ? "Siap" : "Belum siap"}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-[#7E8B86]">
                    {g.lat.toFixed(4)}, {g.lng.toFixed(4)}
                  </td>
                </tr>
              ))}
              {shelters.map((s) => (
                <tr key={`s-${s.id}`}>
                  <td className="px-4 py-2.5 text-xs font-semibold text-[#1d4ed8]">
                    Shelter
                  </td>
                  <td className="px-4 py-2.5 font-medium text-[#11221E]">{s.name}</td>
                  <td className="px-4 py-2.5">{s.remaining_capacity} ekor</td>
                  <td className="px-4 py-2.5">
                    <span className={`px-pill ${s.is_verified ? "" : "px-pill-stale"}`}>
                      {s.is_verified ? "Terverifikasi" : "Belum terverifikasi"}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-[#7E8B86]">
                    {s.lat.toFixed(4)}, {s.lng.toFixed(4)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
