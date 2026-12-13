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
    <section className="ap-card p-4 sm:p-6" aria-label="Aturan pengecualian akses">
      <div>
        <h2 className="text-lg font-semibold text-[#11221E]">
          Aturan Pengecualian Akses
        </h2>
        <p className="text-xs text-[#7E8B86] tabular-nums">
          {exclusions.length} / {INPUT_BOUNDS.MAX_EXCLUSIONS} aturan aktif ·
          Kosongkan satu/dua dimensi sebagai &ldquo;Semua&rdquo;, minimal satu
          dimensi wajib dipilih.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-5 rounded-2xl border border-[#DCE6D4] bg-[#F3F5F0]/60 p-4 sm:p-5"
      >
        <h3 className="text-sm font-bold text-[#11221E]">
          Tambah Aturan Pengecualian Baru
        </h3>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="ex-group"
              className="block text-xs font-semibold text-[#11221E]"
            >
              Kelompok Ternak
            </label>
            <select
              id="ex-group"
              value={groupId}
              onChange={(e) => setGroupId(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-sm"
            >
              <option value="">Semua Kelompok</option>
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
              className="block text-xs font-semibold text-[#11221E]"
            >
              Armada Angkut
            </label>
            <select
              id="ex-vehicle"
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-sm"
            >
              <option value="">Semua Armada</option>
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
              className="block text-xs font-semibold text-[#11221E]"
            >
              Shelter Pengungsian
            </label>
            <select
              id="ex-shelter"
              value={shelterId}
              onChange={(e) => setShelterId(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-sm"
            >
              <option value="">Semua Shelter</option>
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
            className="block text-xs font-semibold text-[#11221E]"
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
            className="mt-1 h-10 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-sm"
          />
        </div>

        <div className="mt-4">
          <button
            type="submit"
            disabled={submitting || exclusions.length >= INPUT_BOUNDS.MAX_EXCLUSIONS}
            className="ap-btn w-full sm:w-auto"
          >
            {submitting ? "Menyimpan…" : "+ Tambah Pengecualian"}
          </button>
        </div>
      </form>

      {/* Mobile Stacked Cards (< md) */}
      <div className="mt-4 space-y-3 md:hidden">
        {exclusions.length === 0 ? (
          <p className="rounded-2xl bg-[#F3F5F0] px-4 py-8 text-center text-sm text-[#7E8B86]">
            Belum ada aturan pengecualian aktif.
          </p>
        ) : (
          exclusions.map((rule) => (
            <article
              key={`m-ex-${rule.id}`}
              className="rounded-2xl border border-[#EDF0E9] bg-[#F3F5F0]/45 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-[#063B36] tabular-nums">
                  Aturan #{rule.id}
                </span>
                <button
                  type="button"
                  onClick={() => void handleDelete(rule)}
                  className="cursor-pointer py-1 text-xs font-semibold text-[#8F1D1D] hover:underline"
                >
                  Hapus
                </button>
              </div>
              <dl className="mt-2.5 space-y-1 text-xs">
                <div className="flex gap-2">
                  <dt className="w-16 shrink-0 text-[#7E8B86]">Kelompok</dt>
                  <dd className="font-medium text-[#11221E]">
                    {rule.group_id
                      ? (groupMap.get(rule.group_id) ?? `Kelompok #${rule.group_id}`)
                      : "Semua"}
                  </dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-16 shrink-0 text-[#7E8B86]">Armada</dt>
                  <dd className="font-medium text-[#11221E]">
                    {rule.vehicle_id
                      ? (vehicleMap.get(rule.vehicle_id) ?? `Armada #${rule.vehicle_id}`)
                      : "Semua"}
                  </dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-16 shrink-0 text-[#7E8B86]">Shelter</dt>
                  <dd className="font-medium text-[#11221E]">
                    {rule.shelter_id
                      ? (shelterMap.get(rule.shelter_id) ?? `Shelter #${rule.shelter_id}`)
                      : "Semua"}
                  </dd>
                </div>
              </dl>
              <p className="mt-2.5 border-t border-[#E6EAE1] pt-2.5 text-xs leading-relaxed text-[#4F5D58]">
                {rule.reason}
              </p>
            </article>
          ))
        )}
      </div>

      {/* Desktop & Tablet Clean Table (md+) */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Tabel aturan pengecualian akses"
        className="ap-table-wrap mt-5 hidden md:block"
      >
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#EDF0E9] text-[11px] font-semibold tracking-wider text-[#7E8B86] uppercase">
              <th scope="col" className="whitespace-nowrap py-3 pr-3 pl-2">ID</th>
              <th scope="col" className="px-3 py-3">Cakupan Pembatasan</th>
              <th scope="col" className="px-3 py-3">Alasan Operasional</th>
              <th scope="col" className="whitespace-nowrap py-3 pr-2 pl-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDF0E9]">
            {exclusions.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center text-sm text-[#7E8B86]">
                  Belum ada aturan pengecualian aktif.
                </td>
              </tr>
            ) : (
              exclusions.map((rule) => (
                <tr key={rule.id} className="transition-colors hover:bg-[#F3F5F0]/60">
                  <td className="whitespace-nowrap py-3.5 pr-3 pl-2 font-mono text-xs font-semibold text-[#063B36] tabular-nums">
                    #{rule.id}
                  </td>
                  <td className="min-w-[200px] px-3 py-3.5 text-xs">
                    <div className="space-y-0.5">
                      {rule.group_id && (
                        <p className="font-semibold text-[#11221E]">
                          Kelompok: {groupMap.get(rule.group_id) ?? `#${rule.group_id}`}
                        </p>
                      )}
                      {rule.vehicle_id && (
                        <p className="font-semibold text-[#11221E]">
                          Armada: {vehicleMap.get(rule.vehicle_id) ?? `#${rule.vehicle_id}`}
                        </p>
                      )}
                      {rule.shelter_id && (
                        <p className="font-semibold text-[#11221E]">
                          Shelter: {shelterMap.get(rule.shelter_id) ?? `#${rule.shelter_id}`}
                        </p>
                      )}
                      <p className="text-[11px] text-[#7E8B86]">
                        {!rule.group_id ? "Semua kelompok" : ""}
                        {!rule.group_id && (!rule.vehicle_id || !rule.shelter_id) ? " · " : ""}
                        {!rule.vehicle_id ? "Semua armada" : ""}
                        {!rule.vehicle_id && !rule.shelter_id ? " · " : ""}
                        {!rule.shelter_id ? "Semua shelter" : ""}
                      </p>
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-xs leading-relaxed text-[#4F5D58]">
                    {rule.reason}
                  </td>
                  <td className="whitespace-nowrap py-3.5 pr-2 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => void handleDelete(rule)}
                      className="cursor-pointer text-xs font-semibold text-[#8F1D1D] hover:underline"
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
