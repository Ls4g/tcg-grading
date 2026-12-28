"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { BetaCode } from "@/lib/beta";

const pretty = (code: string) => code.replace(/(.{4})(?=.)/g, "$1-");

// Admin: make one-time beta codes, see who used them, switch them off.
export default function BetaAdmin({ children }: { children?: React.ReactNode }) {
  const [codes, setCodes] = useState<BetaCode[] | null>(null);
  const [count, setCount] = useState("5");
  const [note, setNote] = useState("");
  const [fresh, setFresh] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/codes");
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { setError(data.error ?? "Couldn't load codes."); return; }
    setCodes(data.codes);
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => { void load(); });
    return () => cancelAnimationFrame(id);
  }, [load]);

  async function make(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    const response = await fetch("/api/admin/codes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ count: Number(count), note }) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) setError(data.error ?? "Couldn't make codes.");
    else { setFresh((data.created as BetaCode[]).map((c) => pretty(c.code))); setNote(""); await load(); }
    setBusy(false);
  }

  async function toggle(code: BetaCode) {
    await fetch("/api/admin/codes", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: code.code, disabled: !code.disabled }) });
    await load();
  }

  const used = codes?.filter((c) => c.usedBy).length ?? 0;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <Link href="/" className="text-sm font-bold underline">← Back to the app</Link>
      <h1 className="mt-3 text-3xl font-extrabold">Admin</h1>
      {children}
      <h2 className="mt-8 text-2xl font-extrabold">Beta codes</h2>
      <p className="text-sm text-[var(--muted)]">Each code works on one account. Switching a code off also takes away that account&apos;s full access.</p>

      <form onSubmit={make} className="chunky mt-5 rounded-3xl bg-[var(--surface)] p-5">
        <h2 className="text-lg font-extrabold">Make codes</h2>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="text-sm font-bold">How many
            <input value={count} onChange={(e) => setCount(e.target.value)} inputMode="numeric" className="mt-1 block w-20 rounded-xl border-2 border-[var(--line)] bg-[var(--surface)] px-3 py-2" />
          </label>
          <label className="min-w-0 flex-1 text-sm font-bold">Note (who it&apos;s for, optional)
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} placeholder="e.g. Discord testers" className="mt-1 block w-full rounded-xl border-2 border-[var(--line)] bg-[var(--surface)] px-3 py-2" />
          </label>
          <button type="submit" disabled={busy} className="rounded-full border-2 border-[var(--ink)] bg-[var(--action)] px-5 py-2.5 font-extrabold text-white shadow-[3px_3px_0_var(--ink)] disabled:opacity-60">
            {busy ? "Making…" : "Make codes"}
          </button>
        </div>
        {fresh.length > 0 && (
          <div className="mt-4 rounded-2xl p-3" style={{ background: "var(--good-soft)" }}>
            <p className="text-sm font-bold">New codes (send one to each tester):</p>
            <p className="mt-1 select-all whitespace-pre-wrap font-mono text-base font-bold">{fresh.join("\n")}</p>
          </div>
        )}
        {error && <p role="alert" className="mt-2 text-sm font-bold" style={{ color: "var(--bad)" }}>{error}</p>}
      </form>

      <section className="mt-6 rounded-3xl border-2 border-[var(--ink)] bg-[var(--surface)] p-5">
        <h2 className="text-lg font-extrabold">All codes {codes && <span className="text-sm font-bold text-[var(--muted)]">({used} of {codes.length} used)</span>}</h2>
        {!codes ? <p className="mt-2 text-sm text-[var(--muted)]">Loading…</p> : codes.length === 0 ? <p className="mt-2 text-sm text-[var(--muted)]">No codes yet.</p> : (
          <ul className="mt-3 divide-y divide-[var(--line)]">
            {[...codes].reverse().map((c) => (
              <li key={c.code} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                <span className="font-mono font-bold" style={{ textDecoration: c.disabled ? "line-through" : "none" }}>{pretty(c.code)}</span>
                <span className="min-w-0 flex-1 text-[var(--muted)]">
                  {c.usedBy ? `Used by ${c.usedEmail ?? "an account"} on ${c.usedAt?.slice(0, 10)}` : "Not used yet"}
                  {c.note ? ` · ${c.note}` : ""}
                </span>
                <button type="button" onClick={() => void toggle(c)} className="rounded-full border-2 border-[var(--ink)] px-3 py-1 text-xs font-bold">
                  {c.disabled ? "Switch on" : "Switch off"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
