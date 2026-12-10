"use client";

import { ApiClientError } from "@/lib/api";

interface ErrorBannerProps {
  error: unknown;
  title?: string;
  onRetry?: () => void;
  retryLabel?: string;
  onDismiss?: () => void;
}

export function ErrorBanner({
  error,
  title = "Terjadi kendala pada permintaan",
  onRetry,
  retryLabel = "Muat Ulang",
  onDismiss,
}: ErrorBannerProps) {
  if (!error) return null;

  const apiErr = error instanceof ApiClientError ? error : null;
  const code = apiErr?.code ?? "CLIENT_ERROR";
  const message =
    apiErr?.message ??
    (error instanceof Error ? error.message : String(error));
  const retryAfter = apiErr?.retryAfterSec;
  const isWarningTone =
    code === "PLAN_STALE" ||
    code === "ASSESSMENT_STALE" ||
    code === "MAGMA_STALE" ||
    code === "REVISION_CONFLICT" ||
    code === "STAGING_CONFLICT" ||
    code === "MAGMA_REFRESH_COOLDOWN" ||
    code === "SOLVER_BUSY";

  return (
    <div
      role="alert"
      className={`rounded-[18px] border p-4 text-sm ${
        isWarningTone
          ? "border-[#e6c667] bg-[#fffbeb] text-[#5c3500]"
          : "border-[#f5b7b7] bg-[#fef2f2] text-[#7f1d1d]"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{title}</span>
            <span
              className={`px-pill ${
                isWarningTone ? "px-pill-stale" : "px-pill-danger"
              }`}
            >
              {code}
            </span>
          </div>
          <p className="leading-relaxed">{message}</p>
          {typeof retryAfter === "number" && (
            <p className="text-xs font-medium tabular-nums">
              Silakan coba kembali setelah {retryAfter} detik.
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-btn-secondary min-h-[36px] px-3.5 text-xs"
            >
              {retryLabel}
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="px-btn-secondary min-h-[36px] px-3 text-xs"
              aria-label="Tutup pemberitahuan"
            >
              Tutup
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
