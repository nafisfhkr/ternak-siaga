"use client";

import { useState, type FormEvent } from "react";
import { createShelter, deleteShelter, patchShelter } from "@/lib/api";
import { INPUT_BOUNDS, isValidCoordinatePair } from "@/lib/contractUtils";
import type { Shelter } from "@/lib/types";

interface SheltersPanelProps {
  token: string;
  shelters: Shelter[];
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

const EMPTY_FORM: ShelterFormState = {
  name: "",
  lat: "-7.6600",
  lng: "110.4200",
  remaining_capacity: "40",
  is_verified: true,
};

export function SheltersPanel({
  token,
  shelters,
  onChanged,
  onError,
}: SheltersPanelProps) {
  const [editing, setEditing] = useState<Shelter | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<ShelterFormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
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
    <section className="px-card p-6" aria-label="Daftar kandang pengungsian">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#121410]">
            Kandang Pengungsian (Shelter)
          </h2>
          <p className="text-xs text-[#4b5243] tabular-nums">
            {shelters.length} / {INPUT_BOUNDS.MAX_SHELTERS} shelter terdaftar ·
            Hanya shelter terverifikasi yang dapat masuk optimasi.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          disabled={shelters.length >= INPUT_BOUNDS.MAX_SHELTERS}
          className="px-btn"
        >
          + Tambah Shelter
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mt-5 rounded-2xl border border-[#dfe5d5] bg-white p-5"
        >
          <h3 className="text-sm font-semibold text-[#121410]">
            {editing ? `Edit Shelter: ${editing.name}` : "Tambah Shelter Baru"}
          </h3>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="s-name"
                className="block text-xs font-semibold text-[#121410]"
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
                className="mt-1 w-full rounded-xl border border-[#d4dec2] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="s-cap"
                className="block text-xs font-semibold text-[#121410]"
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
                className="mt-1 w-full rounded-xl border border-[#d4dec2] px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="s-lat"
                className="block text-xs font-semibold text-[#121410]"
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
                className="mt-1 w-full rounded-xl border border-[#d4dec2] px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="s-lng"
                className="block text-xs font-semibold text-[#121410]"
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
                className="mt-1 w-full rounded-xl border border-[#d4dec2] px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <label className="mt-4 inline-flex cursor-pointer items-center gap-2.5 text-sm text-[#121410]">
            <input
              type="checkbox"
              checked={form.is_verified}
              onChange={(e) =>
                setForm((f) => ({ ...f, is_verified: e.target.checked }))
              }
              className="h-4 w-4 accent-[#4d6a10]"
            />
            <span>Kelayakan awal kandang sudah terverifikasi</span>
          </label>

          <div className="mt-5 flex flex-wrap gap-2">
            <button type="submit" disabled={submitting} className="px-btn">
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
              className="px-btn-secondary"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      <div className="mt-5 overflow-x-auto rounded-2xl border border-[#eef0ea] bg-white">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#eef0ea] bg-[#fafcf7] text-xs text-[#4d6a10] uppercase">
              <th scope="col" className="px-4 py-3 font-semibold">Nama Shelter</th>
              <th scope="col" className="px-4 py-3 font-semibold">Sisa Kapasitas</th>
              <th scope="col" className="px-4 py-3 font-semibold">Kelayakan</th>
              <th scope="col" className="px-4 py-3 font-semibold">Koordinat</th>
              <th scope="col" className="px-4 py-3 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eef0ea] tabular-nums">
            {shelters.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-[#4b5243]">
                  Belum ada shelter terdaftar.
                </td>
              </tr>
            ) : (
              shelters.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-semibold text-[#121410]">{s.name}</td>
                  <td className="px-4 py-3 font-semibold text-[#121410]">
                    {s.remaining_capacity} ekor
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-pill ${s.is_verified ? "" : "px-pill-stale"}`}>
                      {s.is_verified ? "Terverifikasi" : "Belum terverifikasi"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#4b5243]">
                    {s.lat.toFixed(4)}, {s.lng.toFixed(4)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="px-btn-secondary min-h-[34px] px-3 text-xs"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(s)}
                        className="px-btn-secondary min-h-[34px] border-[#f5b7b7] px-3 text-xs text-[#7f1d1d]"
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
