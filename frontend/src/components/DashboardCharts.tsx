"use client";

import { useState } from "react";

interface KpiDonutCardProps {
  label: string;
  valueText: string;
  sublabel: string;
  percent: number;
  accent: "green" | "yellow";
}

export function KpiDonutCard({
  label,
  valueText,
  sublabel,
  percent,
  accent,
}: KpiDonutCardProps) {
  const safePct = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - safePct / 100);
  const strokeColor = accent === "green" ? "#5B8731" : "#F2D55C";
  const dotClass = accent === "green" ? "bg-[#5B8731]" : "bg-[#E6C545]";

  return (
    <div className="ap-tile flex items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`}
            aria-hidden="true"
          />
          <span className="truncate text-xs font-semibold text-[#11221E]">
            {label}
          </span>
        </div>
        <p className="mt-2 text-2xl font-bold tracking-tight text-[#11221E] tabular-nums">
          {valueText}
        </p>
        <p className="mt-1 truncate text-[11px] text-[#7E8B86] tabular-nums">
          {sublabel}
        </p>
      </div>

      <div className="relative h-[66px] w-[66px] shrink-0">
        <svg
          viewBox="0 0 66 66"
          className="h-full w-full -rotate-90"
          role="img"
          aria-label={`${label}: ${safePct} persen`}
        >
          <circle
            cx="33"
            cy="33"
            r={radius}
            fill="none"
            stroke="#E3E7DE"
            strokeWidth="5.5"
          />
          <circle
            cx="33"
            cy="33"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 0.6s ease" }}
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-[#11221E] tabular-nums">
          {safePct}%
        </span>
      </div>
    </div>
  );
}

export interface CapacityBarDatum {
  key: string;
  label: string;
  primaryValue: number; // Yellow bar (Kebutuhan / Sapi Siap)
  secondaryValue: number; // Deep teal bar (Kapasitas / Teralokasi)
  tooltipText: string;
}

interface CapacityBarChartProps {
  data: CapacityBarDatum[];
  primaryLegend: string;
  secondaryLegend: string;
}

export function CapacityBarChart({
  data,
  primaryLegend,
  secondaryLegend,
}: CapacityBarChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number>(
    data.length > 1 ? 1 : 0
  );

  const maxRaw = Math.max(
    10,
    ...data.flatMap((d) => [d.primaryValue, d.secondaryValue])
  );
  // Round ceiling up to a clean multiple of 20
  const maxVal = Math.ceil(maxRaw / 20) * 20;
  const ticks = [maxVal, Math.round(maxVal * 0.66), Math.round(maxVal * 0.33), 0];

  if (data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-2xl bg-[#F3F5F0] text-sm text-[#7E8B86]">
        Belum ada data kapasitas untuk divisualisasikan.
      </div>
    );
  }

  return (
    <div>
      <div className="relative flex h-60 items-stretch gap-3 pt-8">
        {/* Y-Axis Ticks */}
        <div className="flex w-10 shrink-0 flex-col justify-between pb-7 text-right text-[11px] font-medium text-[#7E8B86] tabular-nums">
          {ticks.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>

        {/* Chart Area */}
        <div className="relative flex flex-1 flex-col justify-end">
          {/* Horizontal dashed grid lines */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 bottom-7 flex flex-col justify-between"
            aria-hidden="true"
          >
            {ticks.map((t) => (
              <div
                key={t}
                className="w-full border-b border-dashed border-[#EDF0E9]"
              />
            ))}
          </div>

          {/* Paired Vertical Bars */}
          <div className="relative z-10 flex h-full items-end justify-around gap-2">
            {data.map((item, idx) => {
              const pPct = Math.max(4, Math.round((item.primaryValue / maxVal) * 100));
              const sPct = Math.max(
                4,
                Math.round((item.secondaryValue / maxVal) * 100)
              );
              const isHighlighted = hoveredIdx === idx;

              return (
                <button
                  key={item.key}
                  type="button"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onFocus={() => setHoveredIdx(idx)}
                  onClick={() => setHoveredIdx(idx)}
                  className="group relative flex h-full flex-1 cursor-pointer flex-col items-center justify-end focus:outline-none"
                  aria-label={`${item.label}: ${item.tooltipText}`}
                >
                  {/* Floating dark forest-teal tooltip pill (Air Pay signature) */}
                  {isHighlighted && (
                    <span className="pointer-events-none absolute -top-7 z-20 whitespace-nowrap rounded-lg bg-[#063B36] px-2.5 py-1 text-[11px] font-semibold text-white shadow-md tabular-nums">
                      {item.tooltipText}
                    </span>
                  )}

                  <div className="flex h-[calc(100%-28px)] w-full items-end justify-center gap-2 pb-1">
                    <span
                      className="w-2.5 rounded-full bg-[#F7DF6B] transition-all duration-300 sm:w-3"
                      style={{ height: `${pPct}%` }}
                    />
                    <span
                      className="w-2.5 rounded-full bg-[#063B36] transition-all duration-300 sm:w-3"
                      style={{ height: `${sPct}%` }}
                    />
                  </div>

                  <span
                    className={`mt-1.5 max-w-[84px] truncate text-[11px] transition-colors ${
                      isHighlighted
                        ? "font-semibold text-[#11221E]"
                        : "font-medium text-[#7E8B86]"
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Legend */}
      <div className="mt-4 flex flex-wrap items-center justify-center gap-6 text-xs font-medium text-[#11221E]">
        <span className="inline-flex items-center gap-2">
          <span
            className="h-2.5 w-4 rounded-full bg-[#F7DF6B]"
            aria-hidden="true"
          />
          <span>{primaryLegend}</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            className="h-2.5 w-4 rounded-full bg-[#063B36]"
            aria-hidden="true"
          />
          <span>{secondaryLegend}</span>
        </span>
      </div>
    </div>
  );
}
