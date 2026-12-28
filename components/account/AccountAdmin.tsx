"use client";

import { useState } from "react";
import type { AdminAccount } from "@/app/api/admin/accounts/route";
import { leftText, PACK, PLANS, resetText, shortDate, type PlanId } from "@/lib/plans";

const pill = "rounded-full border-2 border-[var(--ink)] px-3 py-1 text-sm font-bold disabled:opacity-60";

// Admin: see what an account has left, and give it a plan or a pack.
export default function AccountAdmin() {
  const [email, setEmail] = useState("");
  const [account, setAccount] = useState<AdminAccount | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(body: Record<string, string>) {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/accounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({}));
      if (response.ok) setAccount(data); else { setError(data.error ?? "That didn't work."); if (body.action === "find") setAccount(null); }
    } catch {
      setError("That didn't work.");
    }
    setBusy(false);
  }
  const act = (body: Record<string, string>) => account && void send({ email: account.email, ...body });
  const a = account?.allowance;

  return (
    <section className="chunky mt-5 rounded-3xl bg-[var(--surface)] p-5">
      <h2 className="text-lg font-extrabold">Plans and packs</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">Give an account a plan or a pack by hand. Nobody is charged.</p>
      <form onSubmit={(e) => { e.preventDefault(); void send({ email, action: "find" }); }} className="mt-3 flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 text-sm font-bold">Account email
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 block w-full rounded-xl border-2 border-[var(--line)] bg-[var(--surface)] px-3 py-2" />
        </label>
        <button type="submit" disabled={busy} className="rounded-full border-2 border-[var(--ink)] bg-[var(--action)] px-5 py-2.5 font-extrabold text-white shadow-[3px_3px_0_var(--ink)] disabled:opacity-60">Find</button>
      </form>
      {account && a && (
        <div className="mt-4 rounded-2xl bg-[var(--bg)] p-4 text-sm">
          <p className="break-all font-bold">{account.email}</p>
          {account.tester && <p className="mt-1">Has a beta code, so nothing is counted. A plan or pack only matters if the code is switched off.</p>}
          <p className="mt-1">{a.plan || a.pack || a.free != null ? `${leftText(a)}. ${resetText(a)}` : "No checks: no plan or pack, and the free tier is off."}</p>
          <ul className="mt-2 space-y-1">
            {account.packs.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>{PACK.name}: {p.checks - p.used} of {p.checks} left, until {shortDate(p.expiresAt)}</span>
                <button type="button" disabled={busy} className="font-bold underline" onClick={() => { if (confirm("Take this pack away?")) act({ action: "remove-pack", pack: p.id }); }}>Remove</button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={pill} disabled={busy} onClick={() => act({ action: "pack" })}>Add a pack ({PACK.checks})</button>
            {(Object.keys(PLANS) as PlanId[]).map((id) => (
              <button key={id} type="button" className={pill} disabled={busy} onClick={() => act({ action: "plan", plan: id })}>{PLANS[id].name}, 1 month from today</button>
            ))}
            {a.plan && <button type="button" className={pill} disabled={busy} onClick={() => { if (confirm("End this plan now?")) act({ action: "end-plan" }); }}>End plan</button>}
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm font-bold" style={{ color: "var(--bad)" }}>{error}</p>}
    </section>
  );
}
