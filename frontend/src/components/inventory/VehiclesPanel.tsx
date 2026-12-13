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
    <section className="ap-card p-4 sm:p-6" aria-label="Daftar armada angkut">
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
          className="ap-btn w-full sm:w-auto"
        >
          + Tambah Armada
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mt-5 rounded-2xl border border-[#DCE6D4] bg-[#F3F5F0]/60 p-4 sm:p-5"
        >
          <h3 className="text-sm font-bold text-[#11221E]">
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
                placeholder="mis. Truk Angkut 06"
                className="mt-1 h-10 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-sm"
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
                className="mt-1 h-10 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-sm tabular-nums"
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
                className="mt-1 h-10 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-sm tabular-nums"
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
            <button type="submit" disabled={submitting} className="ap-btn">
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
              className="ap-btn-secondary"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {/* Mobile Stacked Cards (< md) */}
      <div className="mt-4 space-y-3 md:hidden">
        {vehicles.length === 0 ? (
          <p className="rounded-2xl bg-[#F3F5F0] px-4 py-8 text-center text-sm text-[#7E8B86]">
            Belum ada armada terdaftar.
          </p>
        ) : (
          vehicles.map((v) => (
            <article
              key={`m-veh-${v.id}`}
              className="rounded-2xl border border-[#EDF0E9] bg-[#F3F5F0]/45 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold leading-snug text-[#11221E]">
                  {v.label}
                </p>
                <span className={`px-pill ${v.is_available ? "" : "px-pill-stale"}`}>
                  {v.is_available ? "Tersedia" : "Nonaktif"}
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5C6B66] tabular-nums">
                <span className="whitespace-nowrap">
                  {v.capacity_per_trip} ekor/trip
                </span>
                <span className="whitespace-nowrap">
                  {v.remaining_permitted_trips} trip
                </span>
              </div>

              <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#E6EAE1] pt-3">
                <span className="whitespace-nowrap text-sm font-bold text-[#063B36] tabular-nums">
                  Total {v.total_effective_capacity} ekor
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => openEdit(v)}
                    className="cursor-pointer py-1 text-xs font-semibold text-[#063B36] hover:underline"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(v)}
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
        aria-label="Tabel daftar armada angkut"
        className="ap-table-wrap mt-5 hidden md:block"
      >
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#EDF0E9] text-[11px] font-semibold tracking-wider text-[#7E8B86] uppercase">
              <th scope="col" className="py-3 pr-3 pl-2">Armada</th>
              <th scope="col" className="whitespace-nowrap px-3 py-3 text-right">Kap / Trip</th>
              <th scope="col" className="whitespace-nowrap px-3 py-3 text-right">Sisa Trip</th>
              <th scope="col" className="whitespace-nowrap px-3 py-3 text-right">Total Efektif</th>
              <th scope="col" className="whitespace-nowrap px-3 py-3">Status</th>
              <th scope="col" className="whitespace-nowrap py-3 pr-2 pl-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDF0E9] tabular-nums">
            {vehicles.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-sm text-[#7E8B86]">
                  Belum ada armada terdaftar.
                </td>
              </tr>
            ) : (
              vehicles.map((v) => (
                <tr key={v.id} className="transition-colors hover:bg-[#F3F5F0]/60">
                  <td className="min-w-[180px] py-3.5 pr-3 pl-2 font-semibold text-[#11221E]">
                    {v.label}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-right text-[#4F5D58]">
                    {v.capacity_per_trip} ekor
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-right text-[#4F5D58]">
                    {v.remaining_permitted_trips} trip
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-right font-semibold text-[#063B36]">
                    {v.total_effective_capacity} ekor
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5">
                    <span className={`px-pill ${v.is_available ? "" : "px-pill-stale"}`}>
                      {v.is_available ? "Tersedia" : "Tidak tersedia"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-3.5 pr-2 pl-3 text-right">
                    <div className="inline-flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openEdit(v)}
                        className="cursor-pointer text-xs font-semibold text-[#063B36] hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(v)}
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
