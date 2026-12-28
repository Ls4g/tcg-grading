"use client";

import { useEffect, useState } from "react";
import type { FreeTierStatus } from "@/app/api/admin/free-tier/route";

// Admin: open the app to everyone with a few free checks a week, or close it again.
export default function FreeTierSwitch({ checks }: { checks: number }) {
  const [status, setStatus] = useState<FreeTierStatus | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void fetch("/api/admin/free-tier").then(async (response) => {
      const data = await response.json().catch(() => ({}));
      if (!live) return;
      if (response.ok) setStatus(data); else setError(data.error ?? "Couldn't load this.");
    }).catch(() => { if (live) setError("Couldn't load this."); });
    return () => { live = false; };
  }, []);

  async function flip() {
    if (!status) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/free-tier", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on: !status.on }) });
      const data = await response.json().catch(() => ({}));
      if (response.ok) setStatus(data); else setError(data.error ?? "Couldn't save that.");
    } catch {
      setError("Couldn't save that.");
    }
    setBusy(false);
  }

  return (
    <section className="chunky mt-5 rounded-3xl bg-[var(--surface)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold">Free tier{status && <span className="ml-2 rounded-full px-2.5 py-0.5 text-sm" style={{ background: status.on ? "var(--good-soft)" : "var(--bad-soft)", color: status.on ? "var(--good)" : "var(--bad)" }}>{status.on ? "On" : "Off"}</span>}</h2>
        {status && <button type="button" onClick={flip} disabled={busy} className="rounded-full border-2 border-[var(--ink)] px-4 py-1.5 text-sm font-bold disabled:opacity-60">{busy ? "Saving…" : status.on ? "Switch off" : "Switch on"}</button>}
      </div>
      <p className="mt-2 text-sm text-[var(--muted)]">
        {status?.on ? `Anyone who signs up gets ${checks} checks a week without a code.` : `When it's on, anyone who signs up gets ${checks} checks a week without a code. Right now a code is needed.`}{" "}
        Beta testers keep full access either way.
      </p>
      {status && <p className="mt-1 text-sm text-[var(--muted)]">Free accounts share {status.share} new cards a day. Used today: {status.usedToday}.</p>}
      {error && <p role="alert" className="mt-2 text-sm font-bold" style={{ color: "var(--bad)" }}>{error}</p>}
    </section>
  );
}
