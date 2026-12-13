"use client";

import { useState, type FormEvent } from "react";
import { LocationPicker } from "@/components/LocationPicker";
import { StagingStatusBadge } from "@/components/StatusBadge";
import {
  acceptGroupStaging,
  createGroup,
  deleteGroup,
  patchGroup,
  rejectGroupStaging,
} from "@/lib/api";
import { INPUT_BOUNDS, isValidCoordinatePair } from "@/lib/contractUtils";
import type {
  LivestockGroup,
  MagmaSnapshot,
  Shelter,
  Vehicle,
} from "@/lib/types";

interface GroupsPanelProps {
  token: string;
  groups: LivestockGroup[];
  vehicles: Vehicle[];
  shelters: Shelter[];
  snapshot: MagmaSnapshot | null;
  portalEnabled: boolean;
  onChanged: (notice: string) => Promise<void>;
  onError: (err: unknown) => void;
}

interface GroupFormState {
  group_code: string;
  name: string;
  lat: number;
  lng: number;
  verified_count: string;
  priority: "1" | "2" | "3";
  is_ready: boolean;
  pin: string;
}

const DEFAULT_FALLBACK_COORD = { lat: -7.5407, lng: 110.4457 };

function generateRandomPin(): string {
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return String(arr[0] % 1_000_000).padStart(6, "0");
  }
  return String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0");
}

function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function GroupsPanel({
  token,
  groups,
  vehicles,
  shelters,
  snapshot,
  portalEnabled,
  onChanged,
  onError,
}: GroupsPanelProps) {
  const defaultLat = snapshot?.volcano_lat ?? DEFAULT_FALLBACK_COORD.lat;
  const defaultLng = snapshot?.volcano_lng ?? DEFAULT_FALLBACK_COORD.lng;

  const [editing, setEditing] = useState<LivestockGroup | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showManualInitial, setShowManualInitial] = useState(false);
  const [createdCredentials, setCreatedCredentials] = useState<{
    groupCode: string;
    name: string;
    pin: string;
  } | null>(null);
  const [form, setForm] = useState<GroupFormState>({
    group_code: "",
    name: "",
    lat: defaultLat,
    lng: defaultLng,
    verified_count: "0",
    priority: "2",
    is_ready: false,
    pin: "",
  });
  const [submitting, setSubmitting] = useState(false);

  // Staging review state per group id
  const [stagingNoteById, setStagingNoteById] = useState<
    Record<number, string>
  >({});
  const [stagingBusyId, setStagingBusyId] = useState<number | null>(null);
  const [previewMapGroupId, setPreviewMapGroupId] = useState<number | null>(
    null
  );

  const pendingStaging = groups.filter(
    (g) => g.staging?.status === "PENDING_REVIEW"
  );

  const totalVehicleCap = vehicles
    .filter((v) => v.is_available)
    .reduce((sum, v) => sum + v.total_effective_capacity, 0);
  const verifiedShelters = shelters.filter(
    (s) => s.is_verified && s.remaining_capacity > 0
  );
  const totalShelterCap = verifiedShelters.reduce(
    (sum, s) => sum + s.remaining_capacity,
    0
  );

  function openCreate() {
    setEditing(null);
    setShowManualInitial(false);
    setCreatedCredentials(null);
    setForm({
      group_code: "",
      name: "",
      lat: defaultLat,
      lng: defaultLng,
      verified_count: "0",
      priority: "2",
      is_ready: false,
      pin: portalEnabled ? generateRandomPin() : "",
    });
    setShowForm(true);
  }

  function openEdit(g: LivestockGroup) {
    setEditing(g);
    setShowManualInitial(true);
    setCreatedCredentials(null);
    setForm({
      group_code: g.group_code,
      name: g.name,
      lat: g.lat,
      lng: g.lng,
      verified_count: String(g.verified_count),
      priority: String(g.priority) as "1" | "2" | "3",
      is_ready: g.is_ready,
      pin: "",
    });
    setShowForm(true);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const useManualData = Boolean(editing) || showManualInitial;
    const lat = useManualData ? form.lat : defaultLat;
    const lng = useManualData ? form.lng : defaultLng;
    const verifiedCount = useManualData ? Number(form.verified_count) : 0;
    const priority = (useManualData ? Number(form.priority) : 2) as 1 | 2 | 3;
    const isReady = useManualData ? form.is_ready : false;

    if (!isValidCoordinatePair(lat, lng)) {
      onError(new Error("Titik lokasi kelompok tidak valid."));
      return;
    }
    if (
      !Number.isInteger(verifiedCount) ||
      verifiedCount < INPUT_BOUNDS.MIN_COUNT ||
      verifiedCount > INPUT_BOUNDS.MAX_COUNT
    ) {
      onError(
        new Error("Jumlah sapi terverifikasi harus bilangan bulat 0–100000.")
      );
      return;
    }

    const trimmedPin = form.pin.trim();
    if (!editing && portalEnabled && !trimmedPin) {
      onError(
        new Error(
          "PIN 6 digit wajib diisi saat portal peternak aktif agar kelompok dapat masuk."
        )
      );
      return;
    }
    if (trimmedPin && !/^\d{6}$/.test(trimmedPin)) {
      onError(new Error("PIN peternak harus tepat 6 digit angka bila diisi."));
      return;
    }

    setSubmitting(true);
    try {
      if (editing) {
        await patchGroup(token, editing.id, {
          expected_updated_at: editing.updated_at,
          name: form.name.trim(),
          lat,
          lng,
          verified_count: verifiedCount,
          is_ready: isReady,
          priority,
          ...(trimmedPin ? { pin: trimmedPin } : {}),
        });
        setShowForm(false);
        setEditing(null);
        await onChanged(
          `Data kelompok "${form.name.trim()}" diperbarui. Selaraskan rencana evakuasi agar perubahan ikut terhitung.`
        );
      } else {
        const code = form.group_code.trim();
        const name = form.name.trim();
        await createGroup(token, {
          group_code: code,
          name,
          lat,
          lng,
          verified_count: verifiedCount,
          is_ready: isReady,
          priority,
          species: "sapi",
          ...(trimmedPin ? { pin: trimmedPin } : {}),
        });
        setShowForm(false);
        if (trimmedPin) {
          setCreatedCredentials({ groupCode: code, name, pin: trimmedPin });
        }
        await onChanged(
          useManualData
            ? `Kelompok "${name}" didaftarkan dengan data awal. Selaraskan rencana untuk menghitung alokasi.`
            : `Akun kelompok "${name}" (${code}) berhasil dibuat. Bagikan kode & PIN ke peternak untuk melaporkan jumlah sapi dan titik kumpul.`
        );
      }
    } catch (err) {
      onError(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(g: LivestockGroup) {
    if (
      !window.confirm(
        `Hapus kelompok "${g.name}" (${g.group_code})? Aturan pengecualian terkait akan ikut terhapus.`
      )
    ) {
      return;
    }
    try {
      await deleteGroup(token, g.id, g.updated_at);
      await onChanged(`Kelompok "${g.name}" dihapus.`);
    } catch (err) {
      onError(err);
    }
  }

  async function handleAcceptStaging(g: LivestockGroup) {
    if (!g.staging) return;
    setStagingBusyId(g.id);
    try {
      const note = stagingNoteById[g.id]?.trim();
      await acceptGroupStaging(token, g.id, {
        expected_staging_revision: g.staging.staging_revision,
        ...(note ? { review_note: note } : {}),
      });
      const locationAccepted =
        typeof g.staging.reported_lat === "number" &&
        typeof g.staging.reported_lng === "number";
      setPreviewMapGroupId((prev) => (prev === g.id ? null : prev));
      await onChanged(
        `Laporan ${g.name} disetujui (${g.staging.reported_count ?? g.verified_count} ekor${locationAccepted ? " & titik kumpul baru diterapkan" : ""}). Klik Selaraskan Rencana Evakuasi untuk memperbarui penugasan armada.`
      );
    } catch (err) {
      onError(err);
    } finally {
      setStagingBusyId(null);
    }
  }

  async function handleRejectStaging(g: LivestockGroup) {
    if (!g.staging) return;
    const note = (stagingNoteById[g.id] ?? "").trim();
    if (!note) {
      onError(
        new Error(
          "Isi catatan alasan terlebih dahulu agar peternak tahu apa yang perlu diperbaiki (mis. titik kumpul tidak dapat dilalui truk)."
        )
      );
      return;
    }
    setStagingBusyId(g.id);
    try {
      await rejectGroupStaging(token, g.id, {
        expected_staging_revision: g.staging.staging_revision,
        review_note: note,
      });
      setPreviewMapGroupId((prev) => (prev === g.id ? null : prev));
      await onChanged(
        `Laporan ${g.name} ditolak dengan catatan alasan; data terverifikasi sebelumnya tetap utuh.`
      );
    } catch (err) {
      onError(err);
    } finally {
      setStagingBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* One-time credential notice right after creating a group account */}
      {createdCredentials && (
        <div
          role="status"
          className="rounded-2xl border border-[#063B36]/20 bg-[#F3F5F0] p-4 text-xs text-[#11221E]"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-bold text-[#063B36]">
                Akses Portal Peternak Siap Dibagikan ({createdCredentials.name})
              </p>
              <p className="mt-1 text-[#5C6B66]">
                Catat atau bagikan kode dan PIN berikut ke perwakilan kelompok
                (PIN tidak ditampilkan lagi setelah ditutup):
              </p>
              <div className="mt-2.5 flex flex-wrap gap-3 tabular-nums">
                <span className="rounded-xl bg-white px-3 py-1.5 font-semibold text-[#11221E]">
                  Kode:{" "}
                  <code className="font-bold text-[#063B36]">
                    {createdCredentials.groupCode}
                  </code>
                </span>
                <span className="rounded-xl bg-white px-3 py-1.5 font-semibold text-[#11221E]">
                  PIN:{" "}
                  <code className="font-bold text-[#063B36]">
                    {createdCredentials.pin}
                  </code>
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCreatedCredentials(null)}
              className="cursor-pointer text-xs font-semibold text-[#063B36] hover:underline"
            >
              Sudah dicatat
            </button>
          </div>
        </div>
      )}

      {/* Staging Review Panel (Peternak Reports + Fleet & Location Feasibility) */}
      {(portalEnabled || pendingStaging.length > 0) && (
        <section
          className={`ap-card p-5 ${
            pendingStaging.length > 0
              ? "border-[#ECD67A] bg-[#FEFBEB]/60"
              : ""
          }`}
          aria-label="Antrean verifikasi laporan peternak"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="ap-section-kicker">
                Laporan Masuk dari Peternak
              </h2>
              <p className="mt-1 text-xs text-[#7E8B86]">
                Periksa jumlah sapi, titik kumpul, serta kecukupan armada
                sebelum menyetujui data ke inventaris resmi.
              </p>
            </div>
            <span
              className={`px-pill tabular-nums ${
                pendingStaging.length > 0 ? "px-pill-stale" : "px-pill-neutral"
              }`}
            >
              {pendingStaging.length} menunggu verifikasi
            </span>
          </div>

          {pendingStaging.length === 0 ? (
            <p className="mt-3 text-xs text-[#7E8B86]">
              Belum ada laporan baru dari peternak saat ini.
            </p>
          ) : (
            <div className="mt-4 space-y-3.5">
              {pendingStaging.map((g) => {
                const st = g.staging!;
                const busy = stagingBusyId === g.id;
                const reportedCount = st.reported_count ?? 0;
                const reportedReady = Boolean(st.reported_is_ready);
                const hasNewCoord =
                  typeof st.reported_lat === "number" &&
                  typeof st.reported_lng === "number";
                const targetLat = hasNewCoord ? st.reported_lat! : g.lat;
                const targetLng = hasNewCoord ? st.reported_lng! : g.lng;

                // Feasibility calculations against current fleet & shelters
                const otherReadyCattle = groups
                  .filter((x) => x.id !== g.id && x.is_ready)
                  .reduce((sum, x) => sum + x.verified_count, 0);
                const remainingFleetCap = Math.max(
                  0,
                  totalVehicleCap - otherReadyCattle
                );
                const remainingShelterCap = Math.max(
                  0,
                  totalShelterCap - otherReadyCattle
                );
                const fleetEnough =
                  !reportedReady || reportedCount <= remainingFleetCap;
                const shelterEnough =
                  !reportedReady || reportedCount <= remainingShelterCap;

                const distToVolcanoKm =
                  snapshot?.volcano_lat != null && snapshot?.volcano_lng != null
                    ? haversineKm(
                        targetLat,
                        targetLng,
                        snapshot.volcano_lat,
                        snapshot.volcano_lng
                      )
                    : null;

                let nearestShelter: { name: string; km: number } | null = null;
                for (const sh of verifiedShelters) {
                  const km = haversineKm(targetLat, targetLng, sh.lat, sh.lng);
                  if (!nearestShelter || km < nearestShelter.km) {
                    nearestShelter = { name: sh.name, km };
                  }
                }

                const mapOpen = previewMapGroupId === g.id;

                return (
                  <div
                    key={`staging-${g.id}`}
                    className="rounded-2xl border border-[#E6EAE1] bg-white p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-[#11221E]">
                          {g.name}{" "}
                          <span className="font-normal text-[#7E8B86]">
                            ({g.group_code})
                          </span>
                        </p>
                        <p className="mt-1 text-xs text-[#5C6B66] tabular-nums">
                          Saat ini: <strong>{g.verified_count} ekor</strong> (
                          {g.is_ready ? "Siap" : "Belum siap"}) → Dilaporkan:{" "}
                          <strong className="text-[#063B36]">
                            {reportedCount} ekor
                          </strong>{" "}
                          ({reportedReady ? "Siap diangkut" : "Belum siap"})
                        </p>
                        {st.reported_notes && (
                          <p className="mt-1.5 text-xs text-[#11221E]">
                            Catatan peternak: &ldquo;{st.reported_notes}&rdquo;
                          </p>
                        )}
                      </div>
                      <StagingStatusBadge status={st.status} />
                    </div>

                    {/* Feasibility Check Strip: Armada + Lokasi */}
                    <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div
                        className={`rounded-xl border p-3 text-xs tabular-nums ${
                          fleetEnough && shelterEnough
                            ? "border-[#DCE6D4] bg-[#F3F5F0] text-[#11221E]"
                            : "border-[#ECD67A] bg-[#FEFBEB] text-[#664C00]"
                        }`}
                      >
                        <p className="font-semibold">
                          Cek Kapasitas Armada &amp; Shelter
                        </p>
                        <p className="mt-1 leading-relaxed">
                          Sisa kapasitas armada:{" "}
                          <strong>{remainingFleetCap} ekor</strong> · Sisa
                          shelter: <strong>{remainingShelterCap} ekor</strong>.{" "}
                          {!reportedReady
                            ? "Belum siap diangkut (tidak memakai armada saat ini)."
                            : fleetEnough && shelterEnough
                              ? "Kapasitas mencukupi untuk menjemput kelompok ini."
                              : !fleetEnough
                                ? "Jumlah melebihi sisa kapasitas armada — perlu tambah armada atau atur prioritas."
                                : "Armada cukup, tetapi kapasitas shelter terbatas."}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[#EDF0E9] bg-[#F3F5F0] p-3 text-xs text-[#11221E] tabular-nums">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold">
                            {hasNewCoord
                              ? "Usulan Titik Kumpul Baru"
                              : "Lokasi Titik Kumpul Tersimpan"}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewMapGroupId(mapOpen ? null : g.id)
                            }
                            className="cursor-pointer font-semibold text-[#063B36] hover:underline"
                          >
                            {mapOpen ? "Tutup Peta" : "Cek di Peta"}
                          </button>
                        </div>
                        <p className="mt-1 leading-relaxed text-[#5C6B66]">
                          {distToVolcanoKm !== null
                            ? `${distToVolcanoKm.toFixed(1)} km dari puncak`
                            : `${targetLat.toFixed(4)}, ${targetLng.toFixed(4)}`}
                          {nearestShelter
                            ? ` · Shelter terdekat: ${nearestShelter.name} (${nearestShelter.km.toFixed(1)} km)`
                            : ""}
                        </p>
                      </div>
                    </div>

                    {mapOpen && (
                      <div className="mt-3 rounded-2xl border border-[#EDF0E9] bg-[#F3F5F0] p-3">
                        <p className="mb-2 text-[11px] font-medium text-[#5C6B66] tabular-nums">
                          Pratinjau titik kumpul ({targetLat.toFixed(5)},{" "}
                          {targetLng.toFixed(5)}) — periksa akses jalan untuk
                          truk angkut.
                        </p>
                        <div className="pointer-events-none">
                          <LocationPicker
                            value={{ lat: targetLat, lng: targetLng }}
                            onChange={() => {}}
                          />
                        </div>
                      </div>
                    )}

                    <div className="mt-3.5 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                      <input
                        type="text"
                        maxLength={INPUT_BOUNDS.MAX_NOTE_LEN}
                        value={stagingNoteById[g.id] ?? ""}
                        onChange={(e) =>
                          setStagingNoteById((prev) => ({
                            ...prev,
                            [g.id]: e.target.value,
                          }))
                        }
                        placeholder="Catatan verifikasi (wajib diisi jika menolak)"
                        className="min-h-[40px] w-full rounded-xl border border-[#DCE2D8] bg-[#F3F5F0] px-3 text-xs text-[#11221E] focus:bg-white sm:min-w-[220px] sm:flex-1"
                      />
                      <div className="flex items-center gap-2 sm:shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleAcceptStaging(g)}
                          className="ap-btn min-h-[40px] flex-1 text-xs sm:flex-none"
                        >
                          {busy ? "Memproses…" : "Terima & Verifikasi"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRejectStaging(g)}
                          className="ap-btn-secondary min-h-[40px] border-[#F3C0C0] text-xs text-[#8F1D1D]"
                        >
                          Tolak
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Groups List + Streamlined Registration Form */}
      <section className="ap-card p-4 sm:p-6" aria-label="Daftar kelompok ternak">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[#11221E]">
              Kelompok Ternak Sapi
            </h2>
            <p className="text-xs text-[#7E8B86] tabular-nums">
              {groups.length} / {INPUT_BOUNDS.MAX_GROUPS} kelompok terdaftar
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            disabled={groups.length >= INPUT_BOUNDS.MAX_GROUPS}
            className="ap-btn w-full sm:w-auto"
          >
            + Daftarkan Kelompok
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="mt-5 rounded-2xl border border-[#DCE6D4] bg-[#F3F5F0]/60 p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#11221E]">
                  {editing
                    ? `Edit Kelompok: ${editing.group_code}`
                    : "Daftarkan Akun Kelompok Peternak"}
                </h3>
                {!editing && (
                  <p className="mt-0.5 text-xs text-[#5C6B66]">
                    Cukup daftarkan kode, nama, dan PIN 6 digit. Peternak akan
                    mengisi sendiri jumlah sapi serta titik kumpul di peta, lalu
                    Anda verifikasi di antrean atas.
                  </p>
                )}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {!editing && (
                <div>
                  <label
                    htmlFor="g-code"
                    className="block text-xs font-semibold text-[#11221E]"
                  >
                    Kode Kelompok
                  </label>
                  <input
                    id="g-code"
                    type="text"
                    required
                    maxLength={INPUT_BOUNDS.MAX_GROUP_CODE_LEN}
                    value={form.group_code}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, group_code: e.target.value }))
                    }
                    placeholder="mis. KLP-SELO-04"
                    className="mt-1 h-10 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-sm"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="g-name"
                  className="block text-xs font-semibold text-[#11221E]"
                >
                  Nama Kelompok
                </label>
                <input
                  id="g-name"
                  type="text"
                  required
                  maxLength={INPUT_BOUNDS.MAX_NAME_LEN}
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                  placeholder="mis. Kelompok Tani Selo"
                  className="mt-1 h-10 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="g-pin"
                    className="block text-xs font-semibold text-[#11221E]"
                  >
                    {editing
                      ? "Reset PIN 6 Digit (opsional)"
                      : portalEnabled
                        ? "PIN Portal 6 Digit"
                        : "PIN Portal 6 Digit (opsional)"}
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) => ({ ...f, pin: generateRandomPin() }))
                    }
                    className="cursor-pointer text-[11px] font-semibold text-[#063B36] hover:underline"
                  >
                    Buat PIN Acak
                  </button>
                </div>
                <input
                  id="g-pin"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required={!editing && portalEnabled}
                  value={form.pin}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      pin: e.target.value.replace(/\D/g, "").slice(0, 6),
                    }))
                  }
                  placeholder="6 digit angka"
                  className="mt-1 h-10 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-sm tabular-nums"
                />
              </div>
            </div>

            {/* Toggle for optional manual initial data when creating */}
            {!editing && (
              <div className="mt-4 border-t border-[#E4E8DF] pt-3.5">
                <button
                  type="button"
                  onClick={() => setShowManualInitial((v) => !v)}
                  className="cursor-pointer text-xs font-semibold text-[#063B36] hover:underline"
                >
                  {showManualInitial
                    ? "− Sembunyikan pengisian data awal manual (biarkan peternak melapor sendiri)"
                    : "+ Isi jumlah sapi & titik lokasi secara manual (opsional jika mendata langsung)"}
                </button>
              </div>
            )}

            {(editing || showManualInitial) && (
              <div className="mt-4 space-y-4 rounded-2xl border border-[#E4E8DF] bg-white p-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="g-count"
                      className="block text-xs font-semibold text-[#11221E]"
                    >
                      Jumlah Sapi Terverifikasi (ekor)
                    </label>
                    <input
                      id="g-count"
                      type="number"
                      required
                      min={INPUT_BOUNDS.MIN_COUNT}
                      max={INPUT_BOUNDS.MAX_COUNT}
                      value={form.verified_count}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          verified_count: e.target.value,
                        }))
                      }
                      className="mt-1 h-10 w-full rounded-xl border border-[#DCE2D8] bg-[#F3F5F0] px-3 text-sm tabular-nums focus:bg-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="g-priority"
                      className="block text-xs font-semibold text-[#11221E]"
                    >
                      Prioritas Evakuasi
                    </label>
                    <select
                      id="g-priority"
                      value={form.priority}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          priority: e.target.value as "1" | "2" | "3",
                        }))
                      }
                      className="mt-1 h-10 w-full rounded-xl border border-[#DCE2D8] bg-[#F3F5F0] px-3 text-sm focus:bg-white"
                    >
                      <option value="3">Tinggi / Mendesak (P3)</option>
                      <option value="2">Sedang (P2)</option>
                      <option value="1">Normal (P1)</option>
                    </select>
                  </div>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-[#11221E]">
                  <input
                    type="checkbox"
                    checked={form.is_ready}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, is_ready: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#063B36]"
                  />
                  <span>Kelompok sudah siap dievakuasi di titik kumpul</span>
                </label>

                <div>
                  <p className="text-xs font-semibold text-[#11221E]">
                    Titik Kumpul di Peta
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-[#7E8B86] tabular-nums">
                    Geser peta hingga pin tepat di lokasi kandang/titik kumpul (
                    {form.lat.toFixed(5)}, {form.lng.toFixed(5)}).
                  </p>
                  <div className="mt-2.5">
                    <LocationPicker
                      value={{ lat: form.lat, lng: form.lng }}
                      onChange={(pt) => {
                        if (pt) {
                          setForm((f) => ({ ...f, lat: pt.lat, lng: pt.lng }));
                        }
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-2">
              <button type="submit" disabled={submitting} className="ap-btn">
                {submitting
                  ? "Menyimpan…"
                  : editing
                    ? "Simpan Perubahan"
                    : "Daftarkan Kelompok"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditing(null);
                }}
                className="ap-btn-secondary"
              >
                Batal
              </button>
            </div>
          </form>
        )}

        {/* Mobile Stacked Cards (< md) */}
        <div className="mt-4 space-y-3 md:hidden">
          {groups.length === 0 ? (
            <p className="rounded-2xl bg-[#F3F5F0] px-4 py-8 text-center text-sm text-[#7E8B86]">
              Belum ada kelompok ternak terdaftar.
            </p>
          ) : (
            groups.map((g) => {
              const awaitingFirstReport =
                g.verified_count === 0 && !g.is_ready;
              return (
                <article
                  key={`m-group-${g.id}`}
                  className="rounded-2xl border border-[#EDF0E9] bg-[#F3F5F0]/45 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="whitespace-nowrap font-mono text-xs font-bold text-[#063B36]">
                        {g.group_code}
                      </span>
                      <span className="rounded-md bg-[#E7F0E2] px-1.5 py-0.5 text-[11px] font-bold text-[#063B36] tabular-nums">
                        P{g.priority}
                      </span>
                    </div>
                    <span
                      className={`px-pill ${
                        g.is_ready
                          ? ""
                          : awaitingFirstReport
                            ? "px-pill-neutral"
                            : "px-pill-stale"
                      }`}
                    >
                      {g.is_ready
                        ? "Siap Evakuasi"
                        : awaitingFirstReport
                          ? "Menunggu Laporan"
                          : "Belum Siap"}
                    </span>
                  </div>

                  <p className="mt-2 text-sm font-semibold leading-snug text-[#11221E]">
                    {g.name}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-[#7E8B86] tabular-nums">
                    {awaitingFirstReport
                      ? "Titik kumpul belum ditetapkan"
                      : `${g.lat.toFixed(4)}, ${g.lng.toFixed(4)}`}
                  </p>

                  {g.staging?.status === "PENDING_REVIEW" && (
                    <p className="mt-1.5 rounded-xl bg-[#FEFBEB] px-2.5 py-1.5 text-xs font-medium text-[#6D5100] tabular-nums">
                      Laporan baru: {g.staging.reported_count} ekor menunggu
                      verifikasi
                    </p>
                  )}

                  <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#E6EAE1] pt-3">
                    <span className="whitespace-nowrap text-sm font-bold text-[#11221E] tabular-nums">
                      {awaitingFirstReport ? "Belum dilaporkan" : `${g.verified_count} ekor`}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openEdit(g)}
                        className="cursor-pointer py-1 text-xs font-semibold text-[#063B36] hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(g)}
                        className="cursor-pointer py-1 text-xs font-semibold text-[#8F1D1D] hover:underline"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Desktop & Tablet Crisp Table (md+) */}
        <div
          tabIndex={0}
          role="region"
          aria-label="Tabel daftar kelompok ternak sapi"
          className="ap-table-wrap mt-5 hidden md:block"
        >
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EDF0E9] text-[11px] font-semibold tracking-wider text-[#7E8B86] uppercase">
                <th scope="col" className="whitespace-nowrap py-3 pr-3 pl-2">
                  Kode
                </th>
                <th scope="col" className="px-3 py-3">
                  Kelompok &amp; Lokasi
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-3 text-right">
                  Jumlah
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-3">
                  Status
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-3 text-center">
                  Prioritas
                </th>
                <th scope="col" className="whitespace-nowrap py-3 pr-2 pl-3 text-right">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF0E9] tabular-nums">
              {groups.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-3 py-8 text-center text-sm text-[#7E8B86]"
                  >
                    Belum ada kelompok ternak terdaftar.
                  </td>
                </tr>
              ) : (
                groups.map((g) => {
                  const awaitingFirstReport =
                    g.verified_count === 0 && !g.is_ready;
                  return (
                    <tr
                      key={g.id}
                      className="transition-colors hover:bg-[#F3F5F0]/60"
                    >
                      <td className="whitespace-nowrap py-3.5 pr-3 pl-2 font-mono text-xs font-semibold text-[#063B36]">
                        {g.group_code}
                      </td>
                      <td className="min-w-[200px] px-3 py-3.5">
                        <p className="font-semibold leading-snug text-[#11221E]">
                          {g.name}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-[#7E8B86]">
                          {awaitingFirstReport
                            ? "Titik kumpul belum ditetapkan"
                            : `${g.lat.toFixed(4)}, ${g.lng.toFixed(4)}`}
                        </p>
                        {g.staging?.status === "PENDING_REVIEW" && (
                          <p className="mt-0.5 text-xs font-medium text-[#6D5100]">
                            Laporan baru: {g.staging.reported_count} ekor
                            menunggu verifikasi
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-right font-semibold text-[#11221E]">
                        {awaitingFirstReport ? "—" : `${g.verified_count} ekor`}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5">
                        <span
                          className={`px-pill ${
                            g.is_ready
                              ? ""
                              : awaitingFirstReport
                                ? "px-pill-neutral"
                                : "px-pill-stale"
                          }`}
                        >
                          {g.is_ready
                            ? "Siap Evakuasi"
                            : awaitingFirstReport
                              ? "Menunggu Laporan"
                              : "Belum Siap"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-center">
                        <span className="inline-flex rounded-lg bg-[#F3F5F0] px-2 py-1 text-xs font-bold text-[#063B36]">
                          P{g.priority}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-3.5 pr-2 pl-3 text-right">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => openEdit(g)}
                            className="cursor-pointer text-xs font-semibold text-[#063B36] hover:underline"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(g)}
                            className="cursor-pointer text-xs font-semibold text-[#8F1D1D] hover:underline"
                          >
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
