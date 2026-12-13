"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ErrorBanner } from "@/components/ErrorBanner";
import { getUserMessage } from "@/lib/userMessages";
import {
  ExceptionReviewPanel,
  type DecisionDraft,
} from "@/components/verification/ExceptionReviewPanel";
import { MagmaEvidencePanel } from "@/components/verification/MagmaEvidencePanel";
import {
  ApiClientError,
  confirmAssessment,
  evaluatePlan,
  formatPendingBackendError,
  refreshLocationAssessments,
  refreshMagma,
  solvePlan,
} from "@/lib/api";
import type {
  EvaluateResponse,
  LocationRefreshEntity,
  ReviewDecision,
  ReviewItem,
} from "@/lib/types";
import { useStaffAuth } from "@/lib/useStaffAuth";

function buildInitialDrafts(
  evaluation: EvaluateResponse
): Record<string, DecisionDraft> {
  const drafts: Record<string, DecisionDraft> = {};

  for (const item of evaluation.review_items) {
    const prev = item.previous_decision;
    let defaultAction: "INCLUDE" | "EXCLUDE" | "CONFIRM" =
      item.entity_type === "EXCLUSIONS" || item.entity_type === "DIRECTIVE"
        ? "CONFIRM"
        : (prev?.action ?? "INCLUDE");

    let defaultPriority: 1 | 2 | 3 | null = null;
    if (item.entity_type === "GROUP") {
      const g = evaluation.inventory.groups.find((x) => x.id === item.entity_id);
      if (g && !g.is_ready) {
        defaultAction = "EXCLUDE";
      } else {
        defaultPriority = prev?.priority ?? g?.priority ?? 2;
      }
    } else if (item.entity_type === "VEHICLE") {
      const v = evaluation.inventory.vehicles.find(
        (x) => x.id === item.entity_id
      );
      if (v && (!v.is_available || v.total_effective_capacity <= 0)) {
        defaultAction = "EXCLUDE";
      }
    } else if (item.entity_type === "SHELTER") {
      const s = evaluation.inventory.shelters.find(
        (x) => x.id === item.entity_id
      );
      if (s && (!s.is_verified || s.remaining_capacity <= 0)) {
        defaultAction = "EXCLUDE";
      }
    }

    drafts[item.item_key] = {
      action: defaultAction,
      priority: defaultAction === "INCLUDE" ? defaultPriority : null,
      reason:
        prev?.reason ??
        (item.status === "NEEDS_REVIEW"
          ? "Sudah diperiksa terhadap bukti MAGMA dan kondisi lapangan."
          : "Keputusan sebelumnya masih berlaku."),
      validHours: 4,
      inspected: item.status === "REUSABLE",
      overrideReusable: false,
    };
  }

  return drafts;
}

function getEvidenceRefsForItem(
  item: ReviewItem,
  evaluation: EvaluateResponse
): string[] {
  const refs: string[] = [];
  if (evaluation.snapshot_id) {
    refs.push(`snapshot:${evaluation.snapshot_id}`);
  }
  if (item.entity_type === "GROUP" && item.entity_id) {
    const ga = evaluation.group_assessments.find(
      (a) => a.entity_id === item.entity_id
    );
    if (ga?.location_evidence?.id) {
      refs.push(`location:${ga.location_evidence.id}`);
    }
  } else if (item.entity_type === "SHELTER" && item.entity_id) {
    const sa = evaluation.shelter_assessments.find(
      (a) => a.entity_id === item.entity_id
    );
    if (sa?.location_evidence?.id) {
      refs.push(`location:${sa.location_evidence.id}`);
    }
  }
  return refs;
}

function VerificationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawParentId = searchParams.get("parent_plan_id");
  const parentPlanId =
    rawParentId && Number(rawParentId) > 0 ? Number(rawParentId) : null;

  const { ready, token, user, health, healthError, logout } = useStaffAuth();
  const [evaluation, setEvaluation] = useState<EvaluateResponse | null>(null);
  const [drafts, setDrafts] = useState<Record<string, DecisionDraft>>({});
  const [directiveConfirmed, setDirectiveConfirmed] = useState(false);
  const [directiveNote, setDirectiveNote] = useState("");
  const [initialDirectiveReason, setInitialDirectiveReason] = useState("");

  const [loading, setLoading] = useState(false);
  const [refreshingMagma, setRefreshingMagma] = useState(false);
  const [refreshingLocations, setRefreshingLocations] = useState(false);
  const [mobileMagmaPeek, setMobileMagmaPeek] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedAssessmentId, setConfirmedAssessmentId] = useState<
    number | null
  >(null);
  const [error, setError] = useState<unknown>(null);

  const loadEvaluation = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    setConfirmedAssessmentId(null);

    try {
      const res = await evaluatePlan(token);
      setEvaluation(res);
      setDrafts(buildInitialDrafts(res));
      const directiveItem = res.review_items.find(
        (i) => i.item_key === "DIRECTIVE"
      );
      const baseNote =
        directiveItem?.previous_decision?.reason ??
        (res.plan_mode === "SIMULATION"
          ? "SIMULASI: petugas menyatakan izin operasional berdasarkan skenario latihan."
          : "");
      setDirectiveNote(baseNote);
      setInitialDirectiveReason(directiveItem?.previous_decision?.reason ?? "");
      setDirectiveConfirmed(false);
    } catch (err) {
      setError(formatPendingBackendError(err, "verifikasi & evaluasi (/api/plans/evaluate)"));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (ready && token) {
      void loadEvaluation();
    }
  }, [ready, token, loadEvaluation]);

  async function handleRefreshMagma() {
    if (!token) return;
    setRefreshingMagma(true);
    setError(null);
    try {
      await refreshMagma(token, evaluation?.snapshot?.volcano_code);
      await loadEvaluation();
    } catch (err) {
      setError(err);
    } finally {
      setRefreshingMagma(false);
    }
  }

  async function handleRefreshLocations() {
    if (!token || !evaluation) return;
    const entities: LocationRefreshEntity[] = [
      ...evaluation.inventory.groups.map((g) => ({
        entity_type: "GROUP" as const,
        entity_id: g.id,
      })),
      ...evaluation.inventory.shelters.map((s) => ({
        entity_type: "SHELTER" as const,
        entity_id: s.id,
      })),
    ].slice(0, 10);

    if (entities.length === 0) return;
    setRefreshingLocations(true);
    setError(null);
    try {
      await refreshLocationAssessments(token, { entities });
      await loadEvaluation();
    } catch (err) {
      setError(formatPendingBackendError(err, "verifikasi & evaluasi (/api/plans/evaluate)"));
    } finally {
      setRefreshingLocations(false);
    }
  }

  async function runSolve(assessmentId: number) {
    if (!token) return;
    const plan = await solvePlan(token, {
      assessment_id: assessmentId,
      parent_plan_id: parentPlanId,
    });
    router.push(`/rencana?id=${plan.id}`);
  }

  async function handleVerifyAndSolve() {
    if (!token || !evaluation) return;
    setError(null);

    if (
      !evaluation.can_confirm ||
      !evaluation.snapshot_id ||
      !evaluation.fingerprint.snapshot_content_hash
    ) {
      setError(
        new Error(
          "Bukti aktivitas MAGMA belum memenuhi syarat verifikasi. Periksa blocker terlebih dahulu."
        )
      );
      return;
    }

    if (!directiveConfirmed || !directiveNote.trim()) {
      setError(
        new Error(
          "Catatan arahan operasional dan centang konfirmasi wajib diisi."
        )
      );
      return;
    }

    const uninspected = evaluation.review_items.filter(
      (i) => i.status === "NEEDS_REVIEW" && !drafts[i.item_key]?.inspected
    );
    if (uninspected.length > 0) {
      setError(
        new Error(
          `Masih ada ${uninspected.length} item (${uninspected
            .map((i) => i.item_key)
            .join(", ")}) yang belum dicentang sudah diperiksa.`
        )
      );
      return;
    }

    const decisions: ReviewDecision[] = [];
    const reuseRefs: string[] = [];
    const directiveChanged =
      directiveNote.trim() !== initialDirectiveReason.trim();

    for (const item of evaluation.review_items) {
      const draft = drafts[item.item_key];
      const forceExplicitDirective =
        item.item_key === "DIRECTIVE" && directiveChanged;

      if (
        item.status === "REUSABLE" &&
        item.previous_decision_ref &&
        !draft?.overrideReusable &&
        !forceExplicitDirective
      ) {
        reuseRefs.push(item.previous_decision_ref);
        continue;
      }

      const reasonText =
        item.item_key === "DIRECTIVE"
          ? directiveNote.trim()
          : (draft?.reason ?? "").trim();

      if (!reasonText) {
        setError(
          new Error(`Alasan verifikasi untuk ${item.item_key} tidak boleh kosong.`)
        );
        return;
      }

      const hours = Math.min(8, Math.max(1, draft?.validHours ?? 4));
      decisions.push({
        item_key: item.item_key,
        action: draft?.action ?? "INCLUDE",
        priority:
          item.entity_type === "GROUP" && draft?.action === "INCLUDE"
            ? (draft.priority ?? 2)
            : null,
        reason: reasonText,
        evidence_refs: getEvidenceRefsForItem(item, evaluation),
        valid_until: new Date(Date.now() + hours * 3600 * 1000).toISOString(),
      });
    }

    setSubmitting(true);
    let activeAssessmentId = confirmedAssessmentId;

    try {
      if (activeAssessmentId === null) {
        const confirmed = await confirmAssessment(token, {
          snapshot_id: evaluation.snapshot_id,
          expected_fingerprint: {
            snapshot_content_hash: evaluation.fingerprint.snapshot_content_hash,
            inventory_revision: evaluation.fingerprint.inventory_revision,
            assessment_revision: evaluation.fingerprint.assessment_revision,
          },
          directive_confirmed: true,
          directive_note: directiveNote.trim(),
          decisions,
          reuse_decision_refs: reuseRefs,
        });
        activeAssessmentId = confirmed.id;
        setConfirmedAssessmentId(confirmed.id);
      }

      await runSolve(activeAssessmentId);
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        (err.code === "REVISION_CONFLICT" ||
          err.code === "ASSESSMENT_STALE" ||
          err.code === "MAGMA_STALE")
      ) {
        setConfirmedAssessmentId(null);
      }
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetrySolveOnly() {
    if (!confirmedAssessmentId) return;
    setError(null);
    setSubmitting(true);
    try {
      await runSolve(confirmedAssessmentId);
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        (err.code === "REVISION_CONFLICT" ||
          err.code === "ASSESSMENT_STALE" ||
          err.code === "MAGMA_STALE")
      ) {
        setConfirmedAssessmentId(null);
      }
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell
      activeNav="verifikasi"
      title="Selaraskan Rencana dengan MAGMA"
      subtitle="Cocokkan perubahan data kelompok, armada, dan shelter terhadap rekomendasi resmi MAGMA terbaru sebelum menghitung ulang alokasi evakuasi."
      user={user}
      onLogout={logout}
      health={health}
      healthError={healthError}
      source={evaluation?.snapshot?.source ?? null}
      planMode={evaluation?.plan_mode ?? health?.plan_mode}
      actions={
        token ? (
          <>
            <Link href="/rencana" className="ap-btn-secondary">
              ← Rencana Evakuasi
            </Link>
            <button
              type="button"
              disabled={loading || submitting}
              onClick={() => void loadEvaluation()}
              className="ap-btn-secondary"
            >
              {loading ? "Memuat…" : "Muat Ulang"}
            </button>
          </>
        ) : null
      }
    >
      {!ready ? (
        <div className="ap-card p-6 text-sm text-[#7E8B86]">
          Memeriksa sesi petugas…
        </div>
      ) : !token ? (
        <div className="ap-card p-8 text-center">
          <h2 className="text-lg font-bold text-[#11221E]">
            Masuk Diperlukan untuk Verifikasi &amp; Optimasi
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#7E8B86]">
            Konfirmasi assessment dan eksekusi solver hanya tersedia bagi
            petugas terautentikasi.
          </p>
          <div className="mt-5 flex justify-center">
            <Link href="/login/koordinator" className="ap-btn">
              Masuk sebagai Koordinator
            </Link>
          </div>
        </div>
      ) : loading && !evaluation ? (
        <div className="ap-card p-6 text-sm text-[#7E8B86]">
          Menyiapkan evaluasi bukti dan inventaris…
        </div>
      ) : !evaluation ? (
        <ErrorBanner
          error={error}
          title="Gagal memuat pratinjau evaluasi"
          onRetry={() => void loadEvaluation()}
        />
      ) : (
        <div className="space-y-5">
          {parentPlanId !== null && (
            <div className="rounded-2xl border border-[#DCE6D4] bg-[#F3F5F0] px-4 py-3 text-xs text-[#11221E]">
              <strong className="text-[#063B36]">Penyelarasan Versi Baru:</strong>{" "}
              Hasil perhitungan baru akan dibandingkan langsung terhadap{" "}
              <strong>Rencana Evakuasi #{parentPlanId}</strong>.
            </div>
          )}

          {evaluation.blockers.length > 0 && (
            <div className="space-y-2">
              {evaluation.blockers.map((b) => {
                const canFixWithMagmaRefresh =
                  b.code === "MAGMA_STALE" ||
                  b.code === "MAGMA_SNAPSHOT_UNAVAILABLE";
                return (
                  <div
                    key={b.code}
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F3C0C0] bg-[#FDF2F2] px-4 py-3 text-xs text-[#8F1D1D]"
                  >
                    <span>{getUserMessage(b.code)}</span>
                    {canFixWithMagmaRefresh && (
                      <button
                        type="button"
                        disabled={refreshingMagma || loading}
                        onClick={() => void handleRefreshMagma()}
                        className="ap-btn min-h-[34px] px-3.5 text-xs"
                      >
                        {refreshingMagma
                          ? "Menyegarkan MAGMA…"
                          : "Segarkan Data MAGMA"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {Boolean(error) && (
            <ErrorBanner
              error={error}
              title="Verifikasi atau optimasi belum berhasil"
              onRetry={() => void loadEvaluation()}
              retryLabel="Muat Ulang Pratinjau"
              onDismiss={() => setError(null)}
            />
          )}

          {confirmedAssessmentId !== null && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ECD67A] bg-[#FEFBEB] p-4 text-xs text-[#664C00]"
            >
              <div>
                <p className="font-semibold">
                  Assessment #{confirmedAssessmentId} sudah tersimpan, tetapi
                  solver belum selesai.
                </p>
                <p className="mt-0.5">
                  Anda dapat mencoba hitung ulang langsung tanpa mengisi ulang
                  form verifikasi.
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleRetrySolveOnly()}
                className="ap-btn"
              >
                {submitting
                  ? "Menjalankan Solver…"
                  : `Coba Hitung Ulang (Assessment #${confirmedAssessmentId})`}
              </button>
            </div>
          )}

          {/* Compact Sticky Mobile MAGMA Bar (< lg) so recommendation stays reachable while scrolling */}
          <div className="sticky top-2 z-20 lg:hidden">
            <div className="rounded-2xl border border-[#063B36]/20 bg-[#063B36] px-4 py-2.5 text-white shadow-lg">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-xs font-bold">
                    {evaluation.snapshot?.volcano_name ?? "MAGMA"}
                  </span>
                  {evaluation.snapshot?.status_level && (
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-[#F7DF6B] px-2 py-0.5 text-[10.5px] font-bold text-[#11221E]">
                      {evaluation.snapshot.status_level}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMagmaPeek((v) => !v)}
                  className="shrink-0 cursor-pointer whitespace-nowrap rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/25"
                >
                  {mobileMagmaPeek ? "Tutup Acuan" : "Intip Acuan"}
                </button>
              </div>
              {mobileMagmaPeek && (
                <p className="mt-2 border-t border-white/15 pt-2 text-xs leading-relaxed text-white/90">
                  {evaluation.source_text ??
                    evaluation.snapshot?.recommendation_text ??
                    "Teks rekomendasi tidak tersedia. Tinjau secara manual dari kanal resmi PVMBG/BPBD."}
                </p>
              )}
            </div>
          </div>

          {/* Side-by-Side Workspace — sticky applied directly on the left grid column */}
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="lg:sticky lg:top-6 lg:col-span-5">
              <MagmaEvidencePanel
                evaluation={evaluation}
                locationAwarenessEnabled={
                  health?.features.location_awareness ?? false
                }
                refreshingMagma={refreshingMagma}
                onRefreshMagma={() => void handleRefreshMagma()}
                refreshingLocations={refreshingLocations}
                onRefreshLocations={() => void handleRefreshLocations()}
              />
            </div>

            <div className="lg:col-span-7">
              <ExceptionReviewPanel
                evaluation={evaluation}
                drafts={drafts}
                directiveConfirmed={directiveConfirmed}
                directiveNote={directiveNote}
                submitting={submitting}
                onDraftChange={(key, next) =>
                  setDrafts((prev) => ({ ...prev, [key]: next }))
                }
                onDirectiveConfirmedChange={setDirectiveConfirmed}
                onDirectiveNoteChange={setDirectiveNote}
                onSubmit={() => void handleVerifyAndSolve()}
              />
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function VerificationPage() {
  return (
    <Suspense
      fallback={
        <div className="ap-app mx-auto max-w-7xl p-8 text-sm text-[#7E8B86]">
          Memuat halaman verifikasi…
        </div>
      }
    >
      <VerificationContent />
    </Suspense>
  );
}
