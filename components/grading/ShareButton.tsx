"use client";

import { useState } from "react";

export type ShareResult = {
  name: string;
  detail: string;
  action: string;
  amount: string;
  label: string;
  tone: "good" | "bad" | "thin";
  image: string | null;
};

// Turns the result into a picture. On phones it opens the share sheet
// (Instagram, WhatsApp, Discord…); on computers it downloads the PNG.
export default function ShareButton({ result }: { result: ShareResult }) {
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");

  async function share() {
    setState("busy");
    try {
      const params = new URLSearchParams({ ...result, image: result.image ?? "" });
      const res = await fetch(`/api/share-image?${params}`);
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const fileName = `slab-or-not-${result.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "result"}.png`;
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: `${result.name}: ${result.action}` });
        } catch (error) {
          if ((error as Error).name !== "AbortError") throw error;
        }
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
      setState("idle");
    } catch {
      setState("error");
    }
  }

  return (
    <div className="mt-4">
      <button type="button" onClick={() => void share()} disabled={state === "busy"}
        className="inline-flex items-center gap-2 rounded-full border-2 border-[var(--ink)] bg-[var(--action)] px-4 py-2 text-sm font-extrabold text-white shadow-[3px_3px_0_var(--ink)] transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-60">
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
        </svg>
        {state === "busy" ? "Making image…" : "Share result"}
      </button>
      {state === "error" && <p className="mt-1 text-xs font-bold" style={{ color: "var(--bad)" }}>Couldn&apos;t make the image. Try again.</p>}
    </div>
  );
}
