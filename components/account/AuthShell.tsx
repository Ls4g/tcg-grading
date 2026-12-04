import SiteFooter from "@/components/legal/SiteFooter";

// Page frame for the sign-in, sign-up and beta-code screens.
export default function AuthShell({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center px-4 py-10">
      <div className="mb-6 flex items-center gap-3 self-start">
        <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true" className="shrink-0">
          <rect x="7" y="3" width="26" height="34" rx="4" fill="var(--action)" />
          <rect x="10" y="6" width="20" height="5" rx="1.5" fill="#fff" opacity="0.9" />
          <path d="M14.5 24.5l4 4 7.5-8" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
          <p className="text-sm text-[var(--muted)]">{intro}</p>
        </div>
      </div>
      {children}
      <div className="mt-8 w-full">
        <SiteFooter />
      </div>
    </main>
  );
}
