import Link from "next/link";
import { LEGAL_UPDATED } from "@/lib/legal";

// Readable frame for the terms and privacy pages.
export default function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8">
      <Link href="/" className="text-sm font-bold underline">← Back to the app</Link>
      <h1 className="mt-3 text-3xl font-extrabold">{title}</h1>
      <p className="text-sm text-[var(--muted)]">Last updated {LEGAL_UPDATED}</p>
      <div className="legal mt-6 space-y-4 rounded-3xl border-2 border-[var(--ink)] bg-[var(--surface)] p-5 text-[15px] leading-relaxed sm:p-7">
        {children}
      </div>
    </main>
  );
}
