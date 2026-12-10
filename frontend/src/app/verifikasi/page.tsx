"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ErrorBanner } from "@/components/ErrorBanner";
import {
  ExceptionReviewPanel,
  type DecisionDraft,
} from "@/components/verification/ExceptionReviewPanel";
import { MagmaEvidencePanel } from "@/components/verification/MagmaEvidencePanel";
import {
  ApiClientError,
  confirmAssessment,
  evaluatePlan,
  refreshLocationAssessments,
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
  const [refreshingLocations, setRefreshingLocations] = useState(false);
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
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (ready && token) {
      void loadEvaluation();
    }
  }, [ready, token, loadEvaluation]);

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
      setError(err);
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
      title="Verifikasi Bukti & Hitung Rencana"
      subtitle="Tahap 2 dari 3 — Bandingkan teks rekomendasi resmi MAGMA berdampingan dengan item terdampak, lalu jalankan optimasi alokasi."
      user={user}
      onLogout={logout}
      health={health}
      healthError={healthError}
      source={evaluation?.snapshot?.source ?? null}
      planMode={evaluation?.plan_mode ?? health?.plan_mode}
      actions={
        token ? (
          <Link href="/dashboard" className="px-btn-secondary">
            Kembali ke Dashboard
          </Link>
        ) : null
      }
    >
      {!ready ? (
        <div className="px-card p-6 text-sm text-[#4b5243]">
          Memeriksa sesi petugas…
        </div>
      ) : !token ? (
        <div className="px-card p-8 text-center">
          <h2 className="text-xl font-semibold text-[#121410]">
            Masuk Diperlukan untuk Verifikasi &amp; Optimasi
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#4b5243]">
            Konfirmasi assessment dan eksekusi solver hanya tersedia bagi
            petugas terautentikasi.
          </p>
          <div className="mt-5 flex justify-center">
            <Link href="/login" className="px-btn">
              Masuk sebagai Petugas
            </Link>
          </div>
        </div>
      ) : loading && !evaluation ? (
        <div className="px-card p-6 text-sm text-[#4b5243]">
          Menyiapkan evaluasi bukti dan inventaris…
        </div>
      ) : !evaluation ? (
        <ErrorBanner
          error={error}
          title="Gagal memuat pratinjau evaluasi"
          onRetry={() => void loadEvaluation()}
        />
      ) : (
        <div className="space-y-6">
          {parentPlanId !== null && (
            <div className="rounded-2xl border border-[#dfe5d5] bg-[#f6f9ef] px-4 py-3 text-xs text-[#2c3a10]">
              <strong>Mode Hitung Ulang:</strong> Rencana baru akan dibandingkan
              terhadap <strong>Rencana #{parentPlanId}</strong> (<code>diff_vs_parent</code>).
            </div>
          )}

          {evaluation.blockers.length > 0 && (
            <div className="space-y-2">
              {evaluation.blockers.map((b) => (
                <div
                  key={b.code}
                  role="alert"
                  className="rounded-2xl border border-[#f5b7b7] bg-[#fef2f2] px-4 py-3 text-xs text-[#7f1d1d]"
                >
                  <strong className="mr-2">{b.code}:</strong>
                  {b.message}
                </div>
              ))}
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
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e6c667] bg-[#fffbeb] p-4 text-xs text-[#5c3500]"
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
                className="px-btn"
              >
                {submitting
                  ? "Menjalankan Solver…"
                  : `Coba Hitung Ulang (Assessment #${confirmedAssessmentId})`}
              </button>
            </div>
          )}

          {/* Side-by-Side Workspace */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <MagmaEvidencePanel
                evaluation={evaluation}
                locationAwarenessEnabled={
                  health?.features.location_awareness ?? false
                }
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
                onDraftChange={(key, next) =>
                  setDrafts((prev) => ({ ...prev, [key]: next }))
                }
                onDirectiveConfirmedChange={setDirectiveConfirmed}
                onDirectiveNoteChange={setDirectiveNote}
              />
            </div>
          </div>

          {/* Sticky Action Footer Bar */}
          <div className="px-card flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="text-xs text-[#4b5243] tabular-nums">
              <p className="font-semibold text-[#121410]">
                Revisi Inventaris #{evaluation.fingerprint.inventory_revision} ·
                Revisi Assessment #{evaluation.fingerprint.assessment_revision}
              </p>
              <p className="mt-0.5">
                Satu klik di bawah akan menyimpan verifikasi resmi lalu
                menjalankan solver OR-Tools CP-SAT (target maks 5 detik).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void loadEvaluation()}
                className="px-btn-secondary"
              >
                Muat Ulang Pratinjau
              </button>
              <button
                type="button"
                disabled={submitting || !evaluation.can_confirm}
                onClick={() => void handleVerifyAndSolve()}
                className="px-btn"
              >
                {submitting
                  ? "Menyimpan & Menghitung…"
                  : "Verifikasi & Hitung Rencana"}
              </button>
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
        <div className="px-scope mx-auto max-w-7xl p-8 text-sm text-[#4b5243]">
          Memuat halaman verifikasi…
        </div>
      }
    >
      <VerificationContent />
    </Suspense>
  );
}
