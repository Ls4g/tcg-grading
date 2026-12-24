/* eslint-disable @next/next/no-img-element -- ImageResponse (Satori) renders plain <img>, not next/image */
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { LOGO_PNG_DATA_URL } from "@/lib/shareLogo";
import { SITE_HOST, SITE_NAME } from "@/lib/legal";
import { DOG_POSES, verdictPose } from "@/lib/dogArt";

// Draws one result as a shareable PNG. It only redraws numbers the app has
// already worked out for this user; it makes no price lookups of its own.
// proxy.ts keeps it behind sign-in.

const WIDTH = 1080;
const HEIGHT = 1350;
const CARD_W = 401;
const CARD_H = 560;

// Card pictures may only come from the card databases the app uses, so this
// route can't be used to fetch arbitrary URLs.
const IMAGE_HOSTS = new Set(["assets.tcgdex.net", "images.pokemontcg.io", "optcgapi.com", "www.optcgapi.com", "tcgplayer-cdn.tcgplayer.com"]);

const COLORS = {
  bg: "#fff4e6",
  ink: "#1d1b3a",
  muted: "#5c5872",
  surface: "#ffffff",
  sun: "#ffd23f",
  action: "#5b3fd9",
  good: "#1e7f52",
  goodSoft: "#ddf7ea",
  bad: "#b8321f",
  badSoft: "#ffe3df",
  thin: "#8a5300",
  thinSoft: "#fff0c7",
};

function text(params: URLSearchParams, key: string, max: number) {
  return (params.get(key) ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function imageUrl(raw: string) {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || !IMAGE_HOSTS.has(url.hostname)) return null;
    if (url.hostname === "assets.tcgdex.net") url.pathname = url.pathname.replace(/\/low\.(webp|png|jpg)$/, "/high.$1");
    return url.toString();
  } catch {
    return null;
  }
}

async function cardImage(raw: string) {
  const url = imageUrl(raw);
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok || !(res.headers.get("content-type") ?? "").startsWith("image/")) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > 8_000_000) return null;
    // Re-encode as a plain PNG at the drawn size: the image renderer only reads
    // PNG/JPEG and crashes on some JPEGs, and TCGdex serves webp.
    const png = await sharp(bytes, { limitInputPixels: 25_000_000 }).resize(CARD_W, CARD_H, { fit: "cover" }).png().toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return null;
  }
}

const DOG_W = 440;

/** The mascot for this verdict. Satori can't draw our SVG markup directly, so it goes in as a PNG. */
async function dogImage(amount: string) {
  const { viewBox, art } = DOG_POSES[verdictPose(!amount ? null : amount.startsWith("+") ? 1 : -1)];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${DOG_W}">${art}</svg>`;
  const png = await sharp(Buffer.from(svg)).png().toBuffer({ resolveWithObject: true });
  return { src: `data:image/png;base64,${png.data.toString("base64")}`, width: png.info.width, height: png.info.height };
}

let displayFont: ArrayBuffer | null | undefined;

/** Bricolage Grotesque from Google Fonts; falls back to the default font if that fails. */
async function loadDisplayFont() {
  if (displayFont !== undefined) return displayFont;
  try {
    const css = await (await fetch("https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@800", { signal: AbortSignal.timeout(4000) })).text();
    const src = css.match(/src:\s*url\(([^)]+)\)\s*format\('(?:truetype|opentype)'\)/)?.[1];
    displayFont = src ? await (await fetch(src, { signal: AbortSignal.timeout(4000) })).arrayBuffer() : null;
  } catch {
    displayFont = null;
  }
  return displayFont;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const name = text(params, "name", 60);
  const detail = text(params, "detail", 90);
  const action = text(params, "action", 80);
  const amount = text(params, "amount", 16);
  const label = text(params, "label", 90);
  const tone = (["good", "bad", "thin"] as const).find((t) => t === params.get("tone")) ?? "thin";
  if (!name || !action) return Response.json({ error: "Missing result." }, { status: 400 });

  const [image, font, dog] = await Promise.all([cardImage(params.get("image") ?? ""), loadDisplayFont(), dogImage(amount)]);
  // Long calls ("Grade with PSA if it can get a 9 or better") take two lines, so the pictures shrink to fit.
  const long = action.length > 26;
  const fit = long ? 0.86 : 1;
  const toneColor = COLORS[tone];
  const amountPositive = amount.startsWith("+");
  const display = font ? "Bricolage" : "sans-serif";
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: COLORS.bg, padding: 64, color: COLORS.ink, fontFamily: display }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <img src={LOGO_PNG_DATA_URL} width={84} height={84} alt="" />
          <div style={{ fontSize: 52, fontWeight: 800, letterSpacing: -1 }}>{SITE_NAME}</div>
        </div>

        <div style={{ marginTop: 40, flex: 1, display: "flex", flexDirection: "column", background: COLORS.surface, border: `5px solid ${COLORS.ink}`, borderRadius: 48, boxShadow: `12px 12px 0 ${COLORS.ink}`, padding: 48 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flex: 1, minHeight: 0 }}>
            {image ? (
              <img src={image} alt="" width={CARD_W * fit} height={CARD_H * fit} style={{ borderRadius: 22, border: `4px solid ${COLORS.ink}`, objectFit: "cover" }} />
            ) : (
              <div style={{ width: CARD_W * fit, height: CARD_H * fit, borderRadius: 22, border: `4px dashed ${COLORS.muted}`, display: "flex" }} />
            )}
            <img src={dog.src} width={dog.width * fit} height={dog.height * fit} alt="" />
          </div>
          <div style={{ marginTop: 28, fontSize: 40, fontWeight: 800, display: "flex" }}>{name}</div>
          {detail && <div style={{ marginTop: 4, fontSize: 26, color: COLORS.muted, display: "flex" }}>{detail}</div>}

          <div style={{ marginTop: 24, fontSize: 30, fontWeight: 800, color: toneColor, display: "flex" }}>Our call:</div>
          <div style={{ fontSize: long ? 58 : 76, fontWeight: 800, letterSpacing: -2, lineHeight: 1.05, display: "flex" }}>{action}</div>
          {amount && (
            <div style={{ marginTop: 18, display: "flex", alignItems: "center", gap: 20, background: amountPositive ? COLORS.goodSoft : COLORS.badSoft, borderRadius: 28, padding: "18px 26px" }}>
              <div style={{ fontSize: 64, fontWeight: 800, color: amountPositive ? COLORS.good : COLORS.bad, display: "flex" }}>{amount}</div>
              <div style={{ fontSize: 26, fontWeight: 700, flex: 1, display: "flex" }}>{label}</div>
            </div>
          )}
        </div>

        <div style={{ marginTop: 32, display: "flex", justifyContent: "space-between", fontSize: 22, color: COLORS.muted, fontFamily: "sans-serif" }}>
          <div style={{ display: "flex" }}>Based on past eBay sales · {date}</div>
          <div style={{ display: "flex" }}>{SITE_HOST} · Not financial advice</div>
        </div>
      </div>
    ),
    {
      width: WIDTH,
      height: HEIGHT,
      fonts: font ? [{ name: "Bricolage", data: font, weight: 800, style: "normal" }] : undefined,
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
