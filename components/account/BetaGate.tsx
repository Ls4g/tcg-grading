"use client";

import { SignOutButton } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import AuthShell from "./AuthShell";

// Shown to signed-in accounts that haven't redeemed a beta code yet. optional:
// a free account that chose to enter one, so it can also go back.
export default function BetaGate({ email, optional = false }: { email: string | null; optional?: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/beta/redeem", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "That code didn't work.");
      if (optional) router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That code didn't work.");
      setBusy(false);
    }
  }

  return (
    <AuthShell intro={optional ? "Testing Slabrador for us? Your code removes the weekly limit." : "You're nearly in. Slabrador is in a private beta, so you need a code to start checking cards."}>
      <form onSubmit={submit} className="chunky w-full rounded-3xl bg-[var(--surface)] p-5 text-[var(--fg)] sm:p-6">
        <h2 className="text-xl font-extrabold">Enter your beta code</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">Enter the code you were given. Each code works on one account.</p>
        <label className="mt-4 block text-sm font-bold" htmlFor="beta-code">Beta code</label>
        <input id="beta-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABCD-EFGH" autoComplete="off" autoCapitalize="characters"
          className="mt-1 w-full rounded-xl border-2 border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-lg font-bold uppercase tracking-widest outline-none focus:border-[var(--action)]" />
        {error && <p role="alert" className="mt-2 text-sm font-bold" style={{ color: "var(--bad)" }}>{error}</p>}
        <button type="submit" disabled={busy || !code.trim()}
          className="mt-4 w-full rounded-full border-2 border-[var(--ink)] bg-[var(--action)] px-5 py-2.5 font-extrabold text-white shadow-[3px_3px_0_var(--ink)] disabled:opacity-60">
          {busy ? "Checking…" : "Unlock"}
        </button>
        {optional && <p className="mt-4 text-sm"><Link href="/" className="font-bold underline">Back to checking cards</Link></p>}
        <p className="mt-4 text-xs text-[var(--muted)]">
          Signed in as {email ?? "your account"}. <SignOutButton><button type="button" className="font-bold underline">Sign out</button></SignOutButton>
        </p>
      </form>
    </AuthShell>
  );
}
