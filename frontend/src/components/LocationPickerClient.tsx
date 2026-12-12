"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

interface LocationPickerClientProps {
  value: { lat: number; lng: number } | null;
  onChange: (point: { lat: number; lng: number } | null) => void;
}

interface Point {
  lat: number;
  lng: number;
}

const DEFAULT_CENTER: [number, number] = [-7.58, 110.44];

export default function LocationPickerClient({
  value,
  onChange,
}: LocationPickerClientProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const selectPointRef = useRef<(point: Point, center?: boolean) => void>(() => {});
  const initialValueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const [tileError, setTileError] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!containerRef.current) return;

    const initialValue = initialValueRef.current;
    const initialCenter: [number, number] = initialValue
      ? [initialValue.lat, initialValue.lng]
      : DEFAULT_CENTER;
    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: initialValue ? 15 : 11,
      scrollWheelZoom: false,
    });
    mapRef.current = map;
    map.getContainer().setAttribute("aria-label", "Peta pemilih titik kumpul");

    selectPointRef.current = (point, center = false) => {
      if (center) map.setView([point.lat, point.lng], Math.max(map.getZoom(), 16));
      onChangeRef.current(point);
    };

    const tiles = L.tileLayer(
      "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 18,
      }
    ).addTo(map);
    tiles.on("tileerror", () => setTileError(true));

    const updateCenterPoint = () => {
      const center = map.getCenter();
      onChangeRef.current({ lat: center.lat, lng: center.lng });
    };
    map.on("dragstart", () => setGpsAccuracy(null));
    map.on("moveend", updateCenterPoint);
    if (initialValue) updateCenterPoint();

    return () => {
      map.remove();
      mapRef.current = null;
      selectPointRef.current = () => {};
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!value) setGpsAccuracy(null);
    if (value) {
      const center = map.getCenter();
      if (
        Math.abs(center.lat - value.lat) > 1e-7 ||
        Math.abs(center.lng - value.lng) > 1e-7
      ) {
        map.setView([value.lat, value.lng], map.getZoom());
      }
    }
  }, [value]);

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      setLocationError("Perangkat atau browser ini tidak menyediakan lokasi GPS.");
      return;
    }

    setLocationError(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        setGpsAccuracy(coords.accuracy);
        selectPointRef.current(
          { lat: coords.latitude, lng: coords.longitude },
          true
        );
      },
      (error) => {
        setLocating(false);
        setLocationError(
          error.code === error.PERMISSION_DENIED
            ? "Izin lokasi ditolak. Aktifkan izin lokasi browser atau pilih titik di peta."
            : error.code === error.POSITION_UNAVAILABLE
              ? "Lokasi perangkat belum tersedia. Coba lagi atau pilih titik di peta."
              : "Permintaan lokasi terlalu lama. Coba lagi atau pilih titik di peta."
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={useCurrentLocation}
        disabled={locating}
        className="ap-btn-secondary mb-2 min-h-[40px] px-3.5 text-xs"
      >
        {locating ? "Mencari lokasi…" : "Gunakan lokasi saya"}
      </button>
      {locationError && (
        <p role="status" className="mb-2 text-xs text-[#8F1D1D]">
          {locationError}
        </p>
      )}
      {gpsAccuracy !== null && (
        <p role="status" className="mb-2 text-xs text-[#5C6B66]">
          Perkiraan akurasi GPS sekitar {Math.round(gpsAccuracy)} meter. Geser peta hingga pin di tengah berada di titik kumpul.
        </p>
      )}
      {tileError && (
        <p role="status" className="mb-2 text-xs text-[#8F1D1D]">
          Peta gagal dimuat. Coba muat ulang halaman sebelum mengirim usulan lokasi.
        </p>
      )}
      <div className="relative h-[300px] w-full overflow-hidden rounded-2xl border border-[#DCE2D8]">
        <div ref={containerRef} className="h-full w-full" />
        <svg
          aria-hidden="true"
          viewBox="0 0 32 42"
          className="pointer-events-none absolute left-1/2 top-1/2 z-[500] h-[42px] w-8 -translate-x-1/2 -translate-y-full drop-shadow-md"
        >
          <path
            d="M16 1C7.7 1 1 7.7 1 16c0 10.7 15 25 15 25s15-14.3 15-25C31 7.7 24.3 1 16 1Z"
            fill="#F7DF6B"
            stroke="#063B36"
            strokeWidth="2"
          />
          <circle cx="16" cy="16" r="5" fill="#063B36" />
        </svg>
      </div>
    </div>
  );
}
