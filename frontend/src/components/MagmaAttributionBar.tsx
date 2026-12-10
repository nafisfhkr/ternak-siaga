"use client";

import { useEffect, useRef, useState } from "react";
import type { HealthResponse } from "@/lib/types";

interface MagmaAttributionBarProps {
  health: HealthResponse | null;
  healthError: boolean;
}

export function MagmaAttributionBar({
  health,
  healthError,
}: MagmaAttributionBarProps) {
  const footerRef = useRef<HTMLElement | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = footerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <footer
      id="kepatuhan"
      ref={footerRef}
      className={`px-scope px-footer${inView ? " in-view" : ""}`}
      aria-label="Atribusi data dan kepatuhan PVMBG"
    >
      <div className="px-footer-grid">
        {/* Left: Animated Petalyx-style circular emblem SVG */}
        <a
          href="#beranda"
          aria-label="TernakSiaga kembali ke atas"
          className="inline-flex items-center gap-3 justify-self-start"
        >
          <svg
            width="64"
            height="64"
            viewBox="0 0 80 80"
            className="overflow-visible"
            aria-hidden="true"
          >
            <circle
              cx="40"
              cy="40"
              r="37"
              fill="none"
              stroke="#111111"
              strokeWidth="2.4"
              transform="rotate(-90 40 40)"
              className="px-f-ring"
            />
            <circle cx="26" cy="51" r="5" fill="#111111" />
            <path
              d="M33 53 44 30 57 53"
              fill="none"
              stroke="#111111"
              strokeWidth="9.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="px-f-mark"
            />
          </svg>
          <span className="text-lg font-semibold tracking-tight text-[#121410]">
            TernakSiaga
          </span>
        </a>

        {/* Center: Clean navigation links */}
        <nav className="px-f-links" aria-label="Footer">
          <a href="#beranda">Beranda</a>
          <a href="#inventaris">Inventaris</a>
          <a href="#logistik">Alur Kerja</a>
          <a href="#skenario">Skenario</a>
        </nav>

        {/* Right: Live /health backend status indicator */}
        <div
          className="inline-flex items-center gap-2 rounded-full bg-[#121410]/10 px-3.5 py-2 text-xs font-medium text-[#121410] tabular-nums md:justify-self-end"
          aria-live="polite"
        >
          <span
            className={`h-2 w-2 rounded-full ${
              health
                ? "bg-[#234d0a]"
                : healthError
                  ? "bg-[#7a3e00]"
                  : "bg-[#4a5436]"
            }`}
            aria-hidden="true"
          />
          {health ? (
            <span>Server terhubung</span>
          ) : healthError ? (
            <span>Mode pratinjau lokal</span>
          ) : (
            <span>Memeriksa koneksi…</span>
          )}
        </div>

        {/* Full-width mandatory PVMBG compliance & copyright row */}
        <div className="col-span-full border-t border-[#121410]/15 pt-5 text-center">
          <p className="mx-auto max-w-3xl text-xs leading-relaxed text-[#222b0c]">
            SIMULASI — bukan data resmi MAGMA. TernakSiaga bukan kanal
            peringatan resmi PVMBG dan tidak menerbitkan perintah evakuasi
            otomatis. Keselamatan manusia selalu didahulukan.
          </p>
          <p className="mt-2 text-[11px] text-[#2a330f]">
            © 2026 Tim TernakSiaga
          </p>
        </div>
      </div>
    </footer>
  );
}
