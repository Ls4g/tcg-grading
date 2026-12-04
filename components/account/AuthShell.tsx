import SiteFooter from "@/components/legal/SiteFooter";
import BrandMark from "@/components/BrandMark";

// Page frame for the sign-in, sign-up and beta-code screens.
export default function AuthShell({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center px-4 py-10">
      <div className="mb-6 flex items-center gap-3 self-start">
        <BrandMark />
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
