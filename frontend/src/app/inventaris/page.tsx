"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ErrorBanner } from "@/components/ErrorBanner";
import { ExclusionsPanel } from "@/components/inventory/ExclusionsPanel";
import { GroupsPanel } from "@/components/inventory/GroupsPanel";
import { SheltersPanel } from "@/components/inventory/SheltersPanel";
import { VehiclesPanel } from "@/components/inventory/VehiclesPanel";
import {
  getLatestMagma,
  listExclusions,
  listGroups,
  listShelters,
  listVehicles,
} from "@/lib/api";
import type {
  ExclusionRule,
  LivestockGroup,
  MagmaSnapshot,
  Shelter,
  Vehicle,
} from "@/lib/types";
import { useStaffAuth } from "@/lib/useStaffAuth";

type InventoryTab = "groups" | "vehicles" | "shelters" | "exclusions";

export default function InventoryPage() {
  const { ready, token, user, health, healthError, logout } = useStaffAuth();
  const [activeTab, setActiveTab] = useState<InventoryTab>("groups");
  const [groups, setGroups] = useState<LivestockGroup[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [exclusions, setExclusions] = useState<ExclusionRule[]>([]);
  const [snapshot, setSnapshot] = useState<MagmaSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadInventory = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);

    const [gRes, vRes, sRes, eRes, mRes] = await Promise.allSettled([
      listGroups(token),
      listVehicles(token),
      listShelters(token),
      listExclusions(token),
      getLatestMagma(token),
    ]);

    if (gRes.status === "fulfilled") setGroups(gRes.value.items);
    else setError((prev: unknown) => prev ?? gRes.reason);

    if (vRes.status === "fulfilled") setVehicles(vRes.value.items);
    else setError((prev: unknown) => prev ?? vRes.reason);

    if (sRes.status === "fulfilled") setShelters(sRes.value.items);
    else setError((prev: unknown) => prev ?? sRes.reason);

    if (eRes.status === "fulfilled") setExclusions(eRes.value.items);
    else setError((prev: unknown) => prev ?? eRes.reason);

    if (mRes.status === "fulfilled") setSnapshot(mRes.value);

    setLoading(false);
  }, [token]);

  useEffect(() => {
    if (ready && token) {
      void loadInventory();
    }
  }, [ready, token, loadInventory]);

  async function handleChanged(message: string) {
    setError(null);
    setNotice(message);
    await loadInventory();
  }

  const pendingStagingCount = groups.filter(
    (g) => g.staging?.status === "PENDING_REVIEW"
  ).length;
  const portalEnabled =
    health?.features.peternak_portal ||
    groups.some((g) => g.staging !== null);

  return (
    <AppShell
      activeNav="inventaris"
      title="Manajemen Inventaris & Aturan Akses"
      subtitle="Kelola kelompok ternak sapi, armada angkut, kandang pengungsian, aturan pengecualian, serta antrean verifikasi laporan peternak."
      user={user}
      onLogout={logout}
      health={health}
      healthError={healthError}
      source={snapshot?.source ?? null}
      planMode={snapshot?.plan_mode ?? health?.plan_mode}
      actions={
        token ? (
          <>
            <Link href="/dashboard" className="px-btn-secondary">
              Kembali ke Dashboard
            </Link>
            <Link href="/verifikasi" className="px-btn">
              Verifikasi &amp; Hitung Rencana
            </Link>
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
            Masuk Diperlukan untuk Mengelola Inventaris
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#7E8B86]">
            Perubahan data ternak, armada, shelter, dan aturan pengecualian
            hanya dapat dilakukan oleh petugas terautentikasi.
          </p>
          <div className="mt-5 flex justify-center">
            <Link href="/login" className="ap-btn">
              Masuk sebagai Petugas
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#EDF0E9] bg-[#F3F5F0] px-4 py-3 text-xs text-[#5C6B66]">
            <strong className="text-[#11221E]">Catatan Konsistensi:</strong>{" "}
            Setiap perubahan inventaris material atau penerimaan staging
            otomatis menaikkan revisi data dan menandai rencana aktif sebelumnya
            menjadi <strong className="text-[#063B36]">STALE</strong>.
          </div>

          {Boolean(error) && (
            <ErrorBanner
              error={error}
              title="Operasi inventaris gagal"
              onRetry={() => void loadInventory()}
              onDismiss={() => setError(null)}
            />
          )}

          {notice && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C6DAB9] bg-[#EEF5EA] px-4 py-3 text-sm text-[#1C4A21]"
            >
              <span>{notice}</span>
              <div className="flex items-center gap-3">
                <Link
                  href="/verifikasi"
                  className="font-semibold text-[#063B36] underline"
                >
                  Verifikasi Ulang →
                </Link>
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  className="cursor-pointer text-xs font-semibold text-[#063B36]"
                >
                  Tutup
                </button>
              </div>
            </div>
          )}

          {/* Air Pay Segmented Pill Tabs */}
          <div
            className="flex flex-wrap items-center justify-between gap-3"
            role="tablist"
            aria-label="Kategori inventaris"
          >
            <div className="inline-flex flex-wrap gap-1.5 rounded-2xl bg-[#F3F5F0] p-1.5">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "groups"}
                onClick={() => setActiveTab("groups")}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                  activeTab === "groups"
                    ? "bg-[#063B36] text-white shadow-xs"
                    : "text-[#5C6B66] hover:text-[#11221E]"
                }`}
              >
                <span>Kelompok Ternak ({groups.length})</span>
                {pendingStagingCount > 0 && (
                  <span className="rounded-full bg-[#F7DF6B] px-2 py-0.5 text-[10.5px] font-bold text-[#11221E] tabular-nums">
                    {pendingStagingCount} staging
                  </span>
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "vehicles"}
                onClick={() => setActiveTab("vehicles")}
                className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                  activeTab === "vehicles"
                    ? "bg-[#063B36] text-white shadow-xs"
                    : "text-[#5C6B66] hover:text-[#11221E]"
                }`}
              >
                Armada Angkut ({vehicles.length})
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "shelters"}
                onClick={() => setActiveTab("shelters")}
                className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                  activeTab === "shelters"
                    ? "bg-[#063B36] text-white shadow-xs"
                    : "text-[#5C6B66] hover:text-[#11221E]"
                }`}
              >
                Kandang Pengungsian ({shelters.length})
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "exclusions"}
                onClick={() => setActiveTab("exclusions")}
                className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                  activeTab === "exclusions"
                    ? "bg-[#063B36] text-white shadow-xs"
                    : "text-[#5C6B66] hover:text-[#11221E]"
                }`}
              >
                Aturan Pengecualian ({exclusions.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => void loadInventory()}
              disabled={loading}
              className="ap-btn-secondary min-h-[38px] text-xs"
            >
              {loading ? "Memuat…" : "Muat Ulang Data"}
            </button>
          </div>

          {activeTab === "groups" && (
            <GroupsPanel
              token={token}
              groups={groups}
              portalEnabled={portalEnabled}
              onChanged={handleChanged}
              onError={(err) => {
                setNotice(null);
                setError(err);
              }}
            />
          )}

          {activeTab === "vehicles" && (
            <VehiclesPanel
              token={token}
              vehicles={vehicles}
              onChanged={handleChanged}
              onError={(err) => {
                setNotice(null);
                setError(err);
              }}
            />
          )}

          {activeTab === "shelters" && (
            <SheltersPanel
              token={token}
              shelters={shelters}
              onChanged={handleChanged}
              onError={(err) => {
                setNotice(null);
                setError(err);
              }}
            />
          )}

          {activeTab === "exclusions" && (
            <ExclusionsPanel
              token={token}
              exclusions={exclusions}
              groups={groups}
              vehicles={vehicles}
              shelters={shelters}
              onChanged={handleChanged}
              onError={(err) => {
                setNotice(null);
                setError(err);
              }}
            />
          )}
        </div>
      )}
    </AppShell>
  );
}
