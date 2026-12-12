"use client";

import { useState, type FormEvent } from "react";
import { StagingStatusBadge } from "@/components/StatusBadge";
import {
  acceptGroupStaging,
  createGroup,
  deleteGroup,
  patchGroup,
  rejectGroupStaging,
} from "@/lib/api";
import { INPUT_BOUNDS, isValidCoordinatePair } from "@/lib/contractUtils";
import type { LivestockGroup } from "@/lib/types";

interface GroupsPanelProps {
  token: string;
  groups: LivestockGroup[];
  portalEnabled: boolean;
  onChanged: (notice: string) => Promise<void>;
  onError: (err: unknown) => void;
}

interface GroupFormState {
  group_code: string;
  name: string;
  lat: string;
  lng: string;
  verified_count: string;
  priority: "1" | "2" | "3";
  is_ready: boolean;
  pin: string;
}

const EMPTY_FORM: GroupFormState = {
  group_code: "",
  name: "",
  lat: "-7.5800",
  lng: "110.4500",
  verified_count: "20",
  priority: "2",
  is_ready: true,
  pin: "",
};

export function GroupsPanel({
  token,
  groups,
  portalEnabled,
  onChanged,
  onError,
}: GroupsPanelProps) {
  const [editing, setEditing] = useState<LivestockGroup | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<GroupFormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  // Staging review state per group id
  const [stagingNoteById, setStagingNoteById] = useState<Record<number, string>>({});
  const [stagingBusyId, setStagingBusyId] = useState<number | null>(null);

  const pendingStaging = groups.filter(
    (g) => g.staging?.status === "PENDING_REVIEW"
  );

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  }

  function openEdit(g: LivestockGroup) {
    setEditing(g);
    setForm({
      group_code: g.group_code,
      name: g.name,
      lat: String(g.lat),
      lng: String(g.lng),
      verified_count: String(g.verified_count),
      priority: String(g.priority) as "1" | "2" | "3",
      is_ready: g.is_ready,
      pin: "",
    });
    setShowForm(true);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const lat = Number(form.lat);
    const lng = Number(form.lng);
    const verifiedCount = Number(form.verified_count);
    const priority = Number(form.priority) as 1 | 2 | 3;

    if (!isValidCoordinatePair(lat, lng)) {
      onError(new Error("Koordinat lat [-90, 90] dan lng [-180, 180] harus valid."));
      return;
    }
    if (
      !Number.isInteger(verifiedCount) ||
      verifiedCount < INPUT_BOUNDS.MIN_COUNT ||
      verifiedCount > INPUT_BOUNDS.MAX_COUNT
    ) {
      onError(new Error("Jumlah sapi terverifikasi harus bilangan bulat 0–100000."));
      return;
    }
    const trimmedPin = form.pin.trim();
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
          is_ready: form.is_ready,
          priority,
          ...(trimmedPin ? { pin: trimmedPin } : {}),
        });
        setShowForm(false);
        setEditing(null);
        await onChanged(
          `Kelompok "${form.name.trim()}" diperbarui. Rencana aktif (jika ada) ditandai STALE.`
        );
      } else {
        await createGroup(token, {
          group_code: form.group_code.trim(),
          name: form.name.trim(),
          lat,
          lng,
          verified_count: verifiedCount,
          is_ready: form.is_ready,
          priority,
          species: "sapi",
          ...(trimmedPin ? { pin: trimmedPin } : {}),
        });
        setShowForm(false);
        await onChanged(
          `Kelompok "${form.name.trim()}" ditambahkan. Lakukan verifikasi ulang sebelum solve.`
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
      await onChanged(
        `Laporan staging ${g.name} diterima (${g.staging.reported_count ?? g.verified_count} ekor)${locationAccepted ? "; usulan titik kumpul diterapkan." : "."}`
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
        new Error("Catatan alasan wajib diisi saat menolak laporan staging peternak.")
      );
      return;
    }
    setStagingBusyId(g.id);
    try {
      await rejectGroupStaging(token, g.id, {
        expected_staging_revision: g.staging.staging_revision,
        review_note: note,
      });
      await onChanged(
        `Laporan staging ${g.name} ditolak tanpa mengubah jumlah terverifikasi.`
      );
    } catch (err) {
      onError(err);
    } finally {
      setStagingBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Staging Review Panel (P1) */}
      {(portalEnabled || pendingStaging.length > 0) && (
        <section
          className="px-card border-[#ECD67A] bg-[#FEFBEB] p-5"
          aria-label="Antrean laporan staging peternak"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#11221E]">
                Antrean Verifikasi Laporan Peternak (Staging P1)
              </h2>
              <p className="text-xs text-[#7E8B86]">
                Jumlah, kesiapan, dan usulan lokasi tidak mengubah data solver sebelum Anda klik{" "}
                <strong>Terima Update</strong>.
              </p>
            </div>
            <span className="px-pill px-pill-stale tabular-nums">
              {pendingStaging.length} menunggu review
            </span>
          </div>

          {pendingStaging.length === 0 ? (
            <p className="mt-3 text-xs text-[#7E8B86]">
              Tidak ada laporan staging peternak yang menunggu review saat ini.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {pendingStaging.map((g) => {
                const st = g.staging!;
                const busy = stagingBusyId === g.id;
                return (
                  <div
                    key={`staging-${g.id}`}
                    className="rounded-2xl border border-[#ECD67A] bg-white p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#11221E]">
                          {g.name}{" "}
                          <span className="text-xs font-normal text-[#7E8B86]">
                            ({g.group_code} · Rev #{st.staging_revision})
                          </span>
                        </p>
                        <p className="mt-1 text-xs text-[#7E8B86] tabular-nums">
                          Terverifikasi saat ini:{" "}
                          <strong>{g.verified_count} ekor</strong> (
                          {g.is_ready ? "Siap" : "Belum siap"}) → Dilaporkan:{" "}
                          <strong className="text-[#063B36]">
                            {st.reported_count ?? "—"} ekor
                          </strong>{" "}
                          ({st.reported_is_ready ? "Siap" : "Belum siap"})
                        </p>
                        {st.reported_notes && (
                          <p className="mt-1 text-xs text-[#11221E]">
                            Catatan peternak: &ldquo;{st.reported_notes}&rdquo;
                          </p>
                        )}
                        {typeof st.reported_lat === "number" &&
                          typeof st.reported_lng === "number" && (
                            <p className="mt-1 text-xs text-[#11221E] tabular-nums">
                              Usulan titik kumpul: {st.reported_lat.toFixed(6)},{" "}
                              {st.reported_lng.toFixed(6)} (lokasi tersimpan saat ini:{" "}
                              {g.lat.toFixed(6)}, {g.lng.toFixed(6)})
                            </p>
                          )}
                      </div>
                      <StagingStatusBadge status={st.status} />
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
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
                        placeholder="Catatan petugas (wajib jika tolak)"
                        className="min-h-[38px] min-w-[220px] flex-1 rounded-xl border border-[#DCE2D8] px-3 text-xs text-[#11221E]"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleAcceptStaging(g)}
                        className="px-btn min-h-[38px] text-xs"
                      >
                        {busy ? "Memproses…" : "Terima Update"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRejectStaging(g)}
                        className="px-btn-secondary min-h-[38px] border-[#F3C0C0] text-xs text-[#8F1D1D]"
                      >
                        Tolak
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Groups Header + Create Form */}
      <section className="px-card p-6" aria-label="Daftar kelompok ternak">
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
            className="px-btn"
          >
            + Tambah Kelompok
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="mt-5 rounded-2xl border border-[#EDF0E9] bg-white p-5"
          >
            <h3 className="text-sm font-semibold text-[#11221E]">
              {editing
                ? `Edit Kelompok: ${editing.group_code}`
                : "Tambah Kelompok Ternak Baru"}
            </h3>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
                    placeholder="mis. KLP-DEMO-04"
                    className="mt-1 w-full rounded-xl border border-[#DCE2D8] px-3 py-2 text-sm"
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
                  className="mt-1 w-full rounded-xl border border-[#DCE2D8] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="g-count"
                  className="block text-xs font-semibold text-[#11221E]"
                >
                  Jumlah Sapi (ekor)
                </label>
                <input
                  id="g-count"
                  type="number"
                  required
                  min={INPUT_BOUNDS.MIN_COUNT}
                  max={INPUT_BOUNDS.MAX_COUNT}
                  value={form.verified_count}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, verified_count: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-[#DCE2D8] px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="g-priority"
                  className="block text-xs font-semibold text-[#11221E]"
                >
                  Prioritas Awal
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
                  className="mt-1 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 py-2 text-sm"
                >
                  <option value="3">P3 — Tinggi / Mendesak</option>
                  <option value="2">P2 — Sedang</option>
                  <option value="1">P1 — Normal</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="g-lat"
                  className="block text-xs font-semibold text-[#11221E]"
                >
                  Latitude
                </label>
                <input
                  id="g-lat"
                  type="number"
                  step="any"
                  required
                  value={form.lat}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, lat: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-[#DCE2D8] px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="g-lng"
                  className="block text-xs font-semibold text-[#11221E]"
                >
                  Longitude
                </label>
                <input
                  id="g-lng"
                  type="number"
                  step="any"
                  required
                  value={form.lng}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, lng: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-[#DCE2D8] px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="g-pin"
                  className="block text-xs font-semibold text-[#11221E]"
                >
                  {editing ? "Reset PIN 6 Digit (opsional)" : "PIN Portal 6 Digit (opsional)"}
                </label>
                <input
                  id="g-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={form.pin}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, pin: e.target.value }))
                  }
                  placeholder="Kosongkan jika tidak diisi"
                  className="mt-1 w-full rounded-xl border border-[#DCE2D8] px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            <label className="mt-4 inline-flex cursor-pointer items-center gap-2.5 text-sm text-[#11221E]">
              <input
                type="checkbox"
                checked={form.is_ready}
                onChange={(e) =>
                  setForm((f) => ({ ...f, is_ready: e.target.checked }))
                }
                className="h-4 w-4 accent-[#063B36]"
              />
              <span>Kelompok siap dievakuasi</span>
            </label>

            <div className="mt-5 flex flex-wrap gap-2">
              <button type="submit" disabled={submitting} className="px-btn">
                {submitting
                  ? "Menyimpan…"
                  : editing
                    ? "Simpan Perubahan"
                    : "Simpan Kelompok"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditing(null);
                }}
                className="px-btn-secondary"
              >
                Batal
              </button>
            </div>
          </form>
        )}

        <div className="mt-5 overflow-x-auto rounded-2xl border border-[#EDF0E9] bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EDF0E9] bg-[#F3F5F0] text-xs text-[#063B36] uppercase">
                <th scope="col" className="px-4 py-3 font-semibold">Kode</th>
                <th scope="col" className="px-4 py-3 font-semibold">Kelompok</th>
                <th scope="col" className="px-4 py-3 font-semibold">Jumlah</th>
                <th scope="col" className="px-4 py-3 font-semibold">Kesiapan</th>
                <th scope="col" className="px-4 py-3 font-semibold">Prioritas</th>
                <th scope="col" className="px-4 py-3 font-semibold">Koordinat</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF0E9] tabular-nums">
              {groups.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-[#7E8B86]">
                    Belum ada kelompok ternak terdaftar.
                  </td>
                </tr>
              ) : (
                groups.map((g) => (
                  <tr key={g.id}>
                    <td className="px-4 py-3 font-semibold text-[#11221E]">
                      {g.group_code}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#11221E]">{g.name}</p>
                      {g.staging && g.staging.status !== "NONE" && (
                        <div className="mt-1">
                          <StagingStatusBadge status={g.staging.status} />
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#11221E]">
                      {g.verified_count} ekor
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-pill ${g.is_ready ? "" : "px-pill-stale"}`}>
                        {g.is_ready ? "Siap" : "Belum siap"}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#063B36]">
                      P{g.priority}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#7E8B86]">
                      {g.lat.toFixed(4)}, {g.lng.toFixed(4)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(g)}
                          className="px-btn-secondary min-h-[34px] px-3 text-xs"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(g)}
                          className="px-btn-secondary min-h-[34px] border-[#F3C0C0] px-3 text-xs text-[#8F1D1D]"
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
