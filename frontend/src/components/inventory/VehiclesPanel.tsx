"use client";

import { useState, type FormEvent } from "react";
import { createVehicle, deleteVehicle, patchVehicle } from "@/lib/api";
import { INPUT_BOUNDS } from "@/lib/contractUtils";
import type { Vehicle } from "@/lib/types";

interface VehiclesPanelProps {
  token: string;
  vehicles: Vehicle[];
  onChanged: (notice: string) => Promise<void>;
  onError: (err: unknown) => void;
}

interface VehicleFormState {
  label: string;
  capacity_per_trip: string;
  remaining_permitted_trips: string;
  is_available: boolean;
}

const EMPTY_FORM: VehicleFormState = {
  label: "",
  capacity_per_trip: "6",
  remaining_permitted_trips: "4",
  is_available: true,
};

export function VehiclesPanel({
  token,
  vehicles,
  onChanged,
  onError,
}: VehiclesPanelProps) {
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<VehicleFormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  }

  function openEdit(v: Vehicle) {
    setEditing(v);
    setForm({
      label: v.label,
      capacity_per_trip: String(v.capacity_per_trip),
      remaining_permitted_trips: String(v.remaining_permitted_trips),
      is_available: v.is_available,
    });
    setShowForm(true);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cap = Number(form.capacity_per_trip);
    const trips = Number(form.remaining_permitted_trips);

    if (
      !Number.isInteger(cap) ||
      cap < 1 ||
      cap > INPUT_BOUNDS.MAX_COUNT
    ) {
      onError(new Error("Kapasitas per trip harus bilangan bulat 1–100000."));
      return;
    }
    if (
      !Number.isInteger(trips) ||
      trips < INPUT_BOUNDS.MIN_TRIPS ||
      trips > INPUT_BOUNDS.MAX_TRIPS
    ) {
      onError(new Error("Sisa trip diizinkan harus bilangan bulat 0–1000."));
      return;
    }

    setSubmitting(true);
    try {
      if (editing) {
        await patchVehicle(token, editing.id, {
          expected_updated_at: editing.updated_at,
          label: form.label.trim(),
          capacity_per_trip: cap,
          remaining_permitted_trips: trips,
          is_available: form.is_available,
        });
        setShowForm(false);
        setEditing(null);
        await onChanged(
          `Armada "${form.label.trim()}" diperbarui. Rencana aktif (jika ada) ditandai STALE.`
        );
      } else {
        await createVehicle(token, {
          label: form.label.trim(),
          compatible_species: "sapi",
          capacity_per_trip: cap,
          remaining_permitted_trips: trips,
          is_available: form.is_available,
        });
        setShowForm(false);
        await onChanged(`Armada "${form.label.trim()}" ditambahkan.`);
      }
    } catch (err) {
      onError(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(v: Vehicle) {
    if (!window.confirm(`Hapus armada "${v.label}"?`)) return;
    try {
      await deleteVehicle(token, v.id, v.updated_at);
      await onChanged(`Armada "${v.label}" dihapus.`);
    } catch (err) {
      onError(err);
    }
  }

  return (
    <section className="px-card p-6" aria-label="Daftar armada angkut">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#11221E]">Armada Angkut</h2>
          <p className="text-xs text-[#7E8B86] tabular-nums">
            {vehicles.length} / {INPUT_BOUNDS.MAX_VEHICLES} armada terdaftar
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          disabled={vehicles.length >= INPUT_BOUNDS.MAX_VEHICLES}
          className="px-btn"
        >
          + Tambah Armada
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mt-5 rounded-2xl border border-[#EDF0E9] bg-white p-5"
        >
          <h3 className="text-sm font-semibold text-[#11221E]">
            {editing ? `Edit Armada: ${editing.label}` : "Tambah Armada Baru"}
          </h3>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="v-label"
                className="block text-xs font-semibold text-[#11221E]"
              >
                Label Armada
              </label>
              <input
                id="v-label"
                type="text"
                required
                maxLength={INPUT_BOUNDS.MAX_NAME_LEN}
                value={form.label}
                onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                placeholder="mis. Truk 06 (simulasi)"
                className="mt-1 w-full rounded-xl border border-[#DCE2D8] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="v-cap"
                className="block text-xs font-semibold text-[#11221E]"
              >
                Kapasitas / Trip (ekor)
              </label>
              <input
                id="v-cap"
                type="number"
                required
                min={1}
                max={INPUT_BOUNDS.MAX_COUNT}
                value={form.capacity_per_trip}
                onChange={(e) =>
                  setForm((f) => ({ ...f, capacity_per_trip: e.target.value }))
                }
                className="mt-1 w-full rounded-xl border border-[#DCE2D8] px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="v-trips"
                className="block text-xs font-semibold text-[#11221E]"
              >
                Sisa Trip Diizinkan
              </label>
              <input
                id="v-trips"
                type="number"
                required
                min={INPUT_BOUNDS.MIN_TRIPS}
                max={INPUT_BOUNDS.MAX_TRIPS}
                value={form.remaining_permitted_trips}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    remaining_permitted_trips: e.target.value,
                  }))
                }
                className="mt-1 w-full rounded-xl border border-[#DCE2D8] px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <label className="mt-4 inline-flex cursor-pointer items-center gap-2.5 text-sm text-[#11221E]">
            <input
              type="checkbox"
              checked={form.is_available}
              onChange={(e) =>
                setForm((f) => ({ ...f, is_available: e.target.checked }))
              }
              className="h-4 w-4 accent-[#063B36]"
            />
            <span>Armada tersedia untuk penugasan</span>
          </label>

          <div className="mt-5 flex flex-wrap gap-2">
            <button type="submit" disabled={submitting} className="px-btn">
              {submitting
                ? "Menyimpan…"
                : editing
                  ? "Simpan Perubahan"
                  : "Simpan Armada"}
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
              <th scope="col" className="px-4 py-3 font-semibold">Armada</th>
              <th scope="col" className="px-4 py-3 font-semibold">Kap / Trip</th>
              <th scope="col" className="px-4 py-3 font-semibold">Sisa Trip</th>
              <th scope="col" className="px-4 py-3 font-semibold">Total Efektif</th>
              <th scope="col" className="px-4 py-3 font-semibold">Status</th>
              <th scope="col" className="px-4 py-3 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDF0E9] tabular-nums">
            {vehicles.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-[#7E8B86]">
                  Belum ada armada terdaftar.
                </td>
              </tr>
            ) : (
              vehicles.map((v) => (
                <tr key={v.id}>
                  <td className="px-4 py-3 font-semibold text-[#11221E]">{v.label}</td>
                  <td className="px-4 py-3">{v.capacity_per_trip} ekor</td>
                  <td className="px-4 py-3">{v.remaining_permitted_trips}</td>
                  <td className="px-4 py-3 font-semibold text-[#063B36]">
                    {v.total_effective_capacity} ekor
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-pill ${v.is_available ? "" : "px-pill-stale"}`}>
                      {v.is_available ? "Tersedia" : "Tidak tersedia"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(v)}
                        className="px-btn-secondary min-h-[34px] px-3 text-xs"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(v)}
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
  );
}
