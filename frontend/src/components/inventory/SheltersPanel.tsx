"use client";

import { useState, type FormEvent } from "react";
import { createShelter, deleteShelter, patchShelter } from "@/lib/api";
import { INPUT_BOUNDS, isValidCoordinatePair } from "@/lib/contractUtils";
import type { MagmaSnapshot, Shelter } from "@/lib/types";

interface SheltersPanelProps {
  token: string;
  shelters: Shelter[];
  snapshot?: MagmaSnapshot | null;
  onChanged: (notice: string) => Promise<void>;
  onError: (err: unknown) => void;
}

interface ShelterFormState {
  name: string;
  lat: string;
  lng: string;
  remaining_capacity: string;
  is_verified: boolean;
}

export function SheltersPanel({
  token,
  shelters,
  snapshot = null,
  onChanged,
  onError,
}: SheltersPanelProps) {
  const defaultLat = String(
    snapshot?.volcano_lat != null
      ? Number((snapshot.volcano_lat - 0.18).toFixed(4))
      : -8.308
  );
  const defaultLng = String(
    snapshot?.volcano_lng != null
      ? Number((snapshot.volcano_lng + 0.15).toFixed(4))
      : 114.294
  );

  const [editing, setEditing] = useState<Shelter | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<ShelterFormState>({
    name: "",
    lat: defaultLat,
    lng: defaultLng,
    remaining_capacity: "40",
    is_verified: true,
  });
  const [submitting, setSubmitting] = useState(false);

  function openCreate() {
    setEditing(null);
    setForm({
      name: "",
      lat: defaultLat,
      lng: defaultLng,
      remaining_capacity: "40",
      is_verified: true,
    });
    setShowForm(true);
  }

  function openEdit(s: Shelter) {
    setEditing(s);
    setForm({
      name: s.name,
      lat: String(s.lat),
      lng: String(s.lng),
      remaining_capacity: String(s.remaining_capacity),
      is_verified: s.is_verified,
    });
    setShowForm(true);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const lat = Number(form.lat);
    const lng = Number(form.lng);
    const remainingCapacity = Number(form.remaining_capacity);

    if (!isValidCoordinatePair(lat, lng)) {
      onError(new Error("Koordinat shelter lat [-90, 90] dan lng [-180, 180] harus valid."));
      return;
    }
    if (
      !Number.isInteger(remainingCapacity) ||
      remainingCapacity < INPUT_BOUNDS.MIN_COUNT ||
      remainingCapacity > INPUT_BOUNDS.MAX_COUNT
    ) {
      onError(new Error("Sisa kapasitas shelter harus bilangan bulat 0–100000."));
      return;
    }

    setSubmitting(true);
    try {
      if (editing) {
        await patchShelter(token, editing.id, {
          expected_updated_at: editing.updated_at,
          name: form.name.trim(),
          lat,
          lng,
          remaining_capacity: remainingCapacity,
          is_verified: form.is_verified,
        });
        setShowForm(false);
        setEditing(null);
        await onChanged(
          `Shelter "${form.name.trim()}" diperbarui. Rencana aktif (jika ada) ditandai STALE.`
        );
      } else {
        await createShelter(token, {
          name: form.name.trim(),
          compatible_species: "sapi",
          lat,
          lng,
          remaining_capacity: remainingCapacity,
          is_verified: form.is_verified,
        });
        setShowForm(false);
        await onChanged(`Shelter "${form.name.trim()}" ditambahkan.`);
      }
    } catch (err) {
      onError(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(s: Shelter) {
    if (!window.confirm(`Hapus shelter "${s.name}"?`)) return;
    try {
      await deleteShelter(token, s.id, s.updated_at);
      await onChanged(`Shelter "${s.name}" dihapus.`);
    } catch (err) {
      onError(err);
    }
  }

  return (
    <section className="ap-card p-4 sm:p-6" aria-label="Daftar kandang pengungsian">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#11221E]">
            Kandang Pengungsian (Shelter)
          </h2>
          <p className="text-xs text-[#7E8B86] tabular-nums">
            {shelters.length} / {INPUT_BOUNDS.MAX_SHELTERS} shelter terdaftar ·
            Hanya shelter terverifikasi yang dapat masuk optimasi.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          disabled={shelters.length >= INPUT_BOUNDS.MAX_SHELTERS}
          className="ap-btn w-full sm:w-auto"
        >
          + Tambah Shelter
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mt-5 rounded-2xl border border-[#DCE6D4] bg-[#F3F5F0]/60 p-4 sm:p-5"
        >
          <h3 className="text-sm font-bold text-[#11221E]">
            {editing ? `Edit Shelter: ${editing.name}` : "Tambah Shelter Baru"}
          </h3>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="s-name"
                className="block text-xs font-semibold text-[#11221E]"
              >
                Nama Shelter
              </label>
              <input
                id="s-name"
                type="text"
                required
                maxLength={INPUT_BOUNDS.MAX_NAME_LEN}
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="mt-1 h-10 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="s-cap"
                className="block text-xs font-semibold text-[#11221E]"
              >
                Sisa Kapasitas (ekor)
              </label>
              <input
                id="s-cap"
                type="number"
                required
                min={INPUT_BOUNDS.MIN_COUNT}
                max={INPUT_BOUNDS.MAX_COUNT}
                value={form.remaining_capacity}
                onChange={(e) =>
                  setForm((f) => ({ ...f, remaining_capacity: e.target.value }))
                }
                className="mt-1 h-10 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-sm tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="s-lat"
                className="block text-xs font-semibold text-[#11221E]"
              >
                Latitude
              </label>
              <input
                id="s-lat"
                type="number"
                step="any"
                required
                value={form.lat}
                onChange={(e) => setForm((f) => ({ ...f, lat: e.target.value }))}
                className="mt-1 h-10 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-sm tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="s-lng"
                className="block text-xs font-semibold text-[#11221E]"
              >
                Longitude
              </label>
              <input
                id="s-lng"
                type="number"
                step="any"
                required
                value={form.lng}
                onChange={(e) => setForm((f) => ({ ...f, lng: e.target.value }))}
                className="mt-1 h-10 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-sm tabular-nums"
              />
            </div>
          </div>

          <label className="mt-4 inline-flex cursor-pointer items-center gap-2.5 text-sm text-[#11221E]">
            <input
              type="checkbox"
              checked={form.is_verified}
              onChange={(e) =>
                setForm((f) => ({ ...f, is_verified: e.target.checked }))
              }
              className="h-4 w-4 accent-[#063B36]"
            />
            <span>Kelayakan awal kandang sudah terverifikasi</span>
          </label>

          <div className="mt-5 flex flex-wrap gap-2">
            <button type="submit" disabled={submitting} className="ap-btn">
              {submitting
                ? "Menyimpan…"
                : editing
                  ? "Simpan Perubahan"
                  : "Simpan Shelter"}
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
        {shelters.length === 0 ? (
          <p className="rounded-2xl bg-[#F3F5F0] px-4 py-8 text-center text-sm text-[#7E8B86]">
            Belum ada shelter terdaftar.
          </p>
        ) : (
          shelters.map((s) => (
            <article
              key={`m-shl-${s.id}`}
              className="rounded-2xl border border-[#EDF0E9] bg-[#F3F5F0]/45 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold leading-snug text-[#11221E]">
                  {s.name}
                </p>
                <span className={`px-pill ${s.is_verified ? "" : "px-pill-stale"}`}>
                  {s.is_verified ? "Terverifikasi" : "Belum Verifikasi"}
                </span>
              </div>

              <p className="mt-1 text-[11.5px] text-[#7E8B86] tabular-nums">
                {s.lat.toFixed(4)}, {s.lng.toFixed(4)}
              </p>

              <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#E6EAE1] pt-3">
                <span className="whitespace-nowrap text-sm font-bold text-[#063B36] tabular-nums">
                  Kapasitas {s.remaining_capacity} ekor
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => openEdit(s)}
                    className="cursor-pointer py-1 text-xs font-semibold text-[#063B36] hover:underline"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(s)}
                    className="cursor-pointer py-1 text-xs font-semibold text-[#8F1D1D] hover:underline"
                  >
                    Hapus
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </div>

      {/* Desktop & Tablet Clean Table (md+) */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Tabel daftar kandang pengungsian"
        className="ap-table-wrap mt-5 hidden md:block"
      >
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#EDF0E9] text-[11px] font-semibold tracking-wider text-[#7E8B86] uppercase">
              <th scope="col" className="py-3 pr-3 pl-2">Nama Shelter &amp; Lokasi</th>
              <th scope="col" className="whitespace-nowrap px-3 py-3 text-right">Sisa Kapasitas</th>
              <th scope="col" className="whitespace-nowrap px-3 py-3">Kelayakan</th>
              <th scope="col" className="whitespace-nowrap py-3 pr-2 pl-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDF0E9] tabular-nums">
            {shelters.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center text-sm text-[#7E8B86]">
                  Belum ada shelter terdaftar.
                </td>
              </tr>
            ) : (
              shelters.map((s) => (
                <tr key={s.id} className="transition-colors hover:bg-[#F3F5F0]/60">
                  <td className="min-w-[200px] py-3.5 pr-3 pl-2">
                    <p className="font-semibold leading-snug text-[#11221E]">{s.name}</p>
                    <p className="mt-0.5 text-[11.5px] text-[#7E8B86]">
                      {s.lat.toFixed(4)}, {s.lng.toFixed(4)}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-right font-semibold text-[#063B36]">
                    {s.remaining_capacity} ekor
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5">
                    <span className={`px-pill ${s.is_verified ? "" : "px-pill-stale"}`}>
                      {s.is_verified ? "Terverifikasi" : "Belum terverifikasi"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-3.5 pr-2 pl-3 text-right">
                    <div className="inline-flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="cursor-pointer text-xs font-semibold text-[#063B36] hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(s)}
                        className="cursor-pointer text-xs font-semibold text-[#8F1D1D] hover:underline"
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
  );
}
