"use client";

import { useState, type FormEvent } from "react";
import { createExclusion, deleteExclusion } from "@/lib/api";
import { INPUT_BOUNDS } from "@/lib/contractUtils";
import type {
  ExclusionRule,
  LivestockGroup,
  Shelter,
  Vehicle,
} from "@/lib/types";

interface ExclusionsPanelProps {
  token: string;
  exclusions: ExclusionRule[];
  groups: LivestockGroup[];
  vehicles: Vehicle[];
  shelters: Shelter[];
  onChanged: (notice: string) => Promise<void>;
  onError: (err: unknown) => void;
}

export function ExclusionsPanel({
  token,
  exclusions,
  groups,
  vehicles,
  shelters,
  onChanged,
  onError,
}: ExclusionsPanelProps) {
  const [groupId, setGroupId] = useState<string>("");
  const [vehicleId, setVehicleId] = useState<string>("");
  const [shelterId, setShelterId] = useState<string>("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const groupMap = new Map(groups.map((g) => [g.id, g.name]));
  const vehicleMap = new Map(vehicles.map((v) => [v.id, v.label]));
  const shelterMap = new Map(shelters.map((s) => [s.id, s.name]));

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const gVal = groupId ? Number(groupId) : null;
    const vVal = vehicleId ? Number(vehicleId) : null;
    const sVal = shelterId ? Number(shelterId) : null;

    if (gVal === null && vVal === null && sVal === null) {
      onError(
        new Error(
          "Pilih minimal satu dimensi (Kelompok, Armada, atau Shelter). Aturan wildcard seluruhnya kosong ditolak sistem."
        )
      );
      return;
    }
    if (!reason.trim()) {
      onError(new Error("Alasan pembatasan wajib diisi."));
      return;
    }

    setSubmitting(true);
    try {
      await createExclusion(token, {
        group_id: gVal,
        vehicle_id: vVal,
        shelter_id: sVal,
        reason: reason.trim(),
      });
      setGroupId("");
      setVehicleId("");
      setShelterId("");
      setReason("");
      await onChanged(
        "Aturan pengecualian ditambahkan. Rencana aktif (jika ada) ditandai STALE."
      );
    } catch (err) {
      onError(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(rule: ExclusionRule) {
    if (!window.confirm(`Hapus aturan pengecualian #${rule.id}?`)) return;
    try {
      await deleteExclusion(token, rule.id, rule.updated_at);
      await onChanged(`Aturan pengecualian #${rule.id} dihapus.`);
    } catch (err) {
      onError(err);
    }
  }

  return (
    <section className="px-card p-6" aria-label="Aturan pengecualian akses">
      <div>
        <h2 className="text-lg font-semibold text-[#121410]">
          Aturan Pengecualian (Wildcard Exclusion Rules)
        </h2>
        <p className="text-xs text-[#4b5243] tabular-nums">
          {exclusions.length} / {INPUT_BOUNDS.MAX_EXCLUSIONS} aturan aktif ·
          Kosongkan satu/dua dimensi sebagai wildcard (&ldquo;Semua&rdquo;),
          tetapi minimal satu dimensi wajib dipilih.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-5 rounded-2xl border border-[#dfe5d5] bg-white p-5"
      >
        <h3 className="text-sm font-semibold text-[#121410]">
          Tambah Aturan Pengecualian Baru
        </h3>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="ex-group"
              className="block text-xs font-semibold text-[#121410]"
            >
              Kelompok Ternak
            </label>
            <select
              id="ex-group"
              value={groupId}
              onChange={(e) => setGroupId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#d4dec2] bg-white px-3 py-2 text-sm"
            >
              <option value="">Semua Kelompok (Wildcard)</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.group_code} — {g.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ex-vehicle"
              className="block text-xs font-semibold text-[#121410]"
            >
              Armada Angkut
            </label>
            <select
              id="ex-vehicle"
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#d4dec2] bg-white px-3 py-2 text-sm"
            >
              <option value="">Semua Armada (Wildcard)</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ex-shelter"
              className="block text-xs font-semibold text-[#121410]"
            >
              Shelter Pengungsian
            </label>
            <select
              id="ex-shelter"
              value={shelterId}
              onChange={(e) => setShelterId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#d4dec2] bg-white px-3 py-2 text-sm"
            >
              <option value="">Semua Shelter (Wildcard)</option>
              {shelters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4">
          <label
            htmlFor="ex-reason"
            className="block text-xs font-semibold text-[#121410]"
          >
            Alasan Operasional
          </label>
          <input
            id="ex-reason"
            type="text"
            required
            maxLength={INPUT_BOUNDS.MAX_NOTE_LEN}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="mis. Akses jembatan menuju Shelter B tidak dapat dilalui truk"
            className="mt-1 w-full rounded-xl border border-[#d4dec2] px-3 py-2 text-sm"
          />
        </div>

        <div className="mt-4">
          <button
            type="submit"
            disabled={submitting || exclusions.length >= INPUT_BOUNDS.MAX_EXCLUSIONS}
            className="px-btn"
          >
            {submitting ? "Menyimpan…" : "+ Tambah Pengecualian"}
          </button>
        </div>
      </form>

      <div className="mt-5 overflow-x-auto rounded-2xl border border-[#eef0ea] bg-white">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#eef0ea] bg-[#fafcf7] text-xs text-[#4d6a10] uppercase">
              <th scope="col" className="px-4 py-3 font-semibold">ID</th>
              <th scope="col" className="px-4 py-3 font-semibold">Kelompok</th>
              <th scope="col" className="px-4 py-3 font-semibold">Armada</th>
              <th scope="col" className="px-4 py-3 font-semibold">Shelter</th>
              <th scope="col" className="px-4 py-3 font-semibold">Alasan</th>
              <th scope="col" className="px-4 py-3 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eef0ea]">
            {exclusions.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-[#4b5243]">
                  Belum ada aturan pengecualian aktif.
                </td>
              </tr>
            ) : (
              exclusions.map((rule) => (
                <tr key={rule.id}>
                  <td className="px-4 py-3 font-semibold tabular-nums">
                    #{rule.id}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {rule.group_id
                      ? (groupMap.get(rule.group_id) ?? `Kelompok #${rule.group_id}`)
                      : "Semua (Wildcard)"}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {rule.vehicle_id
                      ? (vehicleMap.get(rule.vehicle_id) ?? `Armada #${rule.vehicle_id}`)
                      : "Semua (Wildcard)"}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {rule.shelter_id
                      ? (shelterMap.get(rule.shelter_id) ?? `Shelter #${rule.shelter_id}`)
                      : "Semua (Wildcard)"}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#121410]">{rule.reason}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void handleDelete(rule)}
                      className="px-btn-secondary min-h-[34px] border-[#f5b7b7] px-3 text-xs text-[#7f1d1d]"
                    >
                      Hapus
                    </button>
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
