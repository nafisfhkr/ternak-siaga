"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { LivestockGroup, Shelter } from "@/lib/types";

export interface EvacuationMapClientProps {
  volcanoName: string;
  volcanoLat: number | null;
  volcanoLng: number | null;
  geometryGeojson?: Record<string, unknown> | null;
  groups: LivestockGroup[];
  shelters: Shelter[];
  onTileError?: () => void;
}

const DEFAULT_CENTER: [number, number] = [-7.58, 110.44];

export default function EvacuationMapClient({
  volcanoName,
  volcanoLat,
  volcanoLng,
  geometryGeojson = null,
  groups,
  shelters,
  onTileError,
}: EvacuationMapClientProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const center: [number, number] =
      volcanoLat !== null && volcanoLng !== null
        ? [volcanoLat, volcanoLng]
        : groups[0]
          ? [groups[0].lat, groups[0].lng]
          : DEFAULT_CENTER;

    const map = L.map(el, {
      center,
      zoom: 12,
      scrollWheelZoom: false,
    });
    mapRef.current = map;

    let tileErrors = 0;
    const tiles = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 18,
    });
    tiles.on("tileerror", () => {
      tileErrors += 1;
      if (tileErrors >= 3 && onTileError) {
        onTileError();
      }
    });
    tiles.addTo(map);

    const boundsPoints: Array<[number, number]> = [];

    if (volcanoLat !== null && volcanoLng !== null) {
      boundsPoints.push([volcanoLat, volcanoLng]);
      L.circleMarker([volcanoLat, volcanoLng], {
        radius: 9,
        color: "#7f1d1d",
        weight: 2,
        fillColor: "#dc2626",
        fillOpacity: 0.85,
      })
        .bindPopup(`<strong>${volcanoName}</strong><br/>Titik referensi gunung api`)
        .addTo(map);
    }

    if (geometryGeojson && typeof geometryGeojson.type === "string") {
      try {
        const layer = L.geoJSON(
          geometryGeojson as unknown as GeoJSON.GeoJsonObject,
          {
          style: {
            color: "#b45309",
            weight: 2,
            fillColor: "#fde68a",
            fillOpacity: 0.25,
          },
        }).addTo(map);
        const geoBounds = layer.getBounds();
        if (geoBounds.isValid()) {
          boundsPoints.push(
            [geoBounds.getSouth(), geoBounds.getWest()],
            [geoBounds.getNorth(), geoBounds.getEast()]
          );
        }
      } catch {
        // Ignore invalid GeoJSON visually; extractor handles UNKNOWN fallback
      }
    }

    for (const g of groups) {
      boundsPoints.push([g.lat, g.lng]);
      L.circleMarker([g.lat, g.lng], {
        radius: 7,
        color: g.is_ready ? "#2c3a10" : "#6b3c00",
        weight: 2,
        fillColor: g.is_ready ? "#b4cd52" : "#fdecc8",
        fillOpacity: 0.95,
      })
        .bindPopup(
          `<strong>${g.name}</strong> (${g.group_code})<br/>` +
            `Jumlah: ${g.verified_count} sapi · Prioritas P${g.priority}<br/>` +
            `Status: ${g.is_ready ? "Siap evakuasi" : "Belum siap"}`
        )
        .addTo(map);
    }

    for (const s of shelters) {
      boundsPoints.push([s.lat, s.lng]);
      L.circleMarker([s.lat, s.lng], {
        radius: 7,
        color: s.is_verified ? "#1d4ed8" : "#6b7280",
        weight: 2,
        fillColor: s.is_verified ? "#93c5fd" : "#e5e7eb",
        fillOpacity: 0.9,
      })
        .bindPopup(
          `<strong>${s.name}</strong><br/>` +
            `Sisa kapasitas: ${s.remaining_capacity} ekor<br/>` +
            `Status: ${s.is_verified ? "Terverifikasi" : "Belum terverifikasi"}`
        )
        .addTo(map);
    }

    if (boundsPoints.length >= 2) {
      map.fitBounds(boundsPoints, { padding: [28, 28], maxZoom: 13 });
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [volcanoName, volcanoLat, volcanoLng, geometryGeojson, groups, shelters, onTileError]);

  return (
    <div
      ref={containerRef}
      className="h-[340px] w-full rounded-2xl border border-[#e4ead9]"
      aria-label="Peta sebaran kelompok ternak dan kandang pengungsian"
    />
  );
}
