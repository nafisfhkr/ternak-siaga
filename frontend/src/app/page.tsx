"use client";

import { useEffect, useState } from "react";
import { getHealth } from "@/lib/api";
import type { HealthResponse } from "@/lib/types";

export default function Home() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    getHealth().then(setHealth).catch(() => setError(true));
  }, []);

  return <main>
    <h1>TernakSiaga</h1>
    <p className="muted">Foundation Phase 0 · SIMULASI — bukan data resmi MAGMA</p>
    <section className="panel" aria-live="polite">
      <h2>Status backend</h2>
      {health ? <p>Terhubung · {health.status} · {health.plan_mode}</p> : error ? <p>Backend belum tersedia. Jalankan FastAPI untuk melihat health.</p> : <p>Memeriksa koneksi…</p>}
    </section>
    <p className="muted">TernakSiaga bukan kanal peringatan resmi PVMBG dan tidak menerbitkan perintah evakuasi otomatis.</p>
  </main>;
}
