"use client";
/* eslint-disable @next/next/no-img-element -- card images come from the card APIs' own CDNs */

import { checksLeft, FREE_HISTORY, leftText, resetText, type Allowance } from "@/lib/plans";
import { PRICE_DAYS, priceAge } from "@/lib/priceAge";
import { UserButton } from "@clerk/nextjs";
import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import Dog from "@/components/brand/Dog";
import { verdictPose } from "@/lib/dogArt";
import ShareButton from "@/components/grading/ShareButton";
import Hero from "@/components/grading/Hero";
import { useBackTrail } from "@/lib/useBackTrail";
import { useEffect, useMemo, useRef, useState } from "react";
import { adviseOn, ODDS_GRADES, oddsAreUsable, outcomesFor, scenariosFor, type CostInputs, type GradeOdds, type OddsGrade } from "@/lib/tcgGrading/advice";
import { customVersion, type CardResult, type CardVersion } from "@/lib/tcgGrading/cards";
import { FEES_CHECKED, GRADER_GUIDES, PSA_PRICES_URL, PSA_TIERS, suggestPsaTier, waitText } from "@/lib/tcgGrading/gradingFees";
import type { Company, Game, ListingVerdict } from "@/lib/tcgGrading/listings";
import { MARKETS, type MarketId } from "@/lib/tcgGrading/market";
import type { PopulationResult } from "@/lib/tcgGrading/population";
import type { PriceResult } from "@/lib/tcgGrading/price";
import type { HistoryEntry } from "@/lib/history";

type Language = "english" | "japanese";
type BatchItem = {
  game: Game; versionKey: string; language: Language; cardName: string; number: string; versionLabel: string;
  /** Ungraded value in the chosen market's currency: TCGplayer's price (converted for the UK) when known, editable per card. */
  rawMarketUsd: number | null;
  /** True once the user typed the ungraded value; otherwise eBay's raw median is used when found. */
  rawFromUser?: boolean;
  /** Condition preset name for this card (sets its grade odds). */
  condition?: string;
  image?: string | null;
};
type BinderGroup = "grade" | "maybe" | "raw" | "nodata";
type BatchRow = BatchItem & ({ ok: true; result: PriceResult } | { ok: false; error: string });

const COST_STORAGE_KEY = "tcg-grading-costs";
const ODDS_STORAGE_KEY = "tcg-grading-odds";
const BATCH_STORAGE_KEY = "tcg-grading-batch";
const BATCH_MAX = 10;
// Brand-ish colours, used only as small markers next to each company.
const COMPANY_COLORS: Partial<Record<Company, string>> = { PSA: "#d6252a", CGC: "#1f5fbf", BGS: "#9a7b2f", SGC: "#1d1d1f", TAG: "#6b46c1", ACE: "#0f8b8d" };
const TILE_LIMIT = 40;

const fmt = (value: number, symbol: string) => `${value < 0 ? "−" : ""}${symbol}${Math.abs(value).toLocaleString("en-GB", { minimumFractionDigits: Math.abs(value) < 100 ? 2 : 0, maximumFractionDigits: Math.abs(value) < 100 ? 2 : 0 })}`;
/** Always US dollars: TCGplayer prices and PSA's US price list. */
const usd = (value: number) => fmt(value, "$");
const MARKET_STORAGE_KEY = "tcg-grading-market";

const ODDS_PRESETS: Array<{ name: string; hint: string; odds: GradeOdds }> = [
  { name: "Pack fresh", hint: "Straight from the pack into a sleeve. Centred, no marks even under a light.", odds: { 10: 60, 9: 30, 8: 10, 7: 0 } },
  { name: "Looks clean", hint: "No wear you can see at arm's length, but you haven't checked closely or it's slightly off-centre.", odds: { 10: 30, 9: 45, 8: 20, 7: 5 } },
  { name: "Played", hint: "Some whitening on the edges, light scratches, or it has been in a binder or deck.", odds: { 10: 5, 9: 30, 8: 40, 7: 25 } },
];
const EMPTY_ODDS: Record<OddsGrade, string> = { 10: "", 9: "", 8: "", 7: "" };

function readJson<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}
function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function numberOrNull(value: string) {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function toOdds(text: Record<OddsGrade, string>): GradeOdds | null {
  if (ODDS_GRADES.every((grade) => text[grade].trim() === "")) return null;
  return Object.fromEntries(ODDS_GRADES.map((grade) => [grade, numberOrNull(text[grade]) ?? 0])) as unknown as GradeOdds;
}

/** Saved checks on the home page before "Show all"; even, to fill two columns. */
const HISTORY_SHOWN = 6;

function Star({ on, size }: { on: boolean; size: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0"><path d="M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3-5.7-3-5.7 3 1.1-6.3L2.8 9.5l6.4-.9z" fill={on ? "var(--sun)" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>;
}

/** One saved check. onStar is null when the account can't add favourites. */
function SavedCard({ entry, opening, onOpen, onStar }: { entry: HistoryEntry; opening: string; onOpen: (entry: HistoryEntry) => void; onStar: ((entry: HistoryEntry) => void) | null }) {
  const symbol = MARKETS[entry.market]?.symbol ?? "$";
  return (
    <li className="relative">
      <button type="button" onClick={() => onOpen(entry)} disabled={Boolean(opening)}
        className="flex h-full w-full items-center gap-4 rounded-3xl border-2 border-[var(--ink)] bg-[var(--surface)] p-3 text-left transition hover:shadow-[4px_4px_0_var(--ink)] disabled:opacity-60">
        {entry.image ? <img src={entry.image} alt="" loading="lazy" className="h-28 w-20 shrink-0 rounded-lg object-contain" /> : <span className="h-28 w-20 shrink-0 rounded-lg bg-[var(--bg)]" />}
        <span className="min-w-0 flex-1">
          <span className={`block ${onStar ? "pr-9" : ""}`}>
            <span className="font-display block truncate text-lg font-extrabold leading-tight">{entry.name}</span>
            <span className="block truncate text-xs text-[var(--muted)]">{entry.number} · {entry.versionLabel}</span>
          </span>
          <span className="mt-2 block space-y-0.5">
            {entry.top.length ? entry.top.map((t) => (
              <span key={t.label} className="flex items-baseline gap-2 text-sm tabular-nums">
                <span className="w-16 shrink-0 font-bold">{t.label}</span>
                <span className="font-extrabold">{fmt(t.median, symbol)}</span>
                <span className="truncate text-xs text-[var(--muted)]">{t.count} sale{t.count === 1 ? "" : "s"}</span>
              </span>
            )) : <span className="block text-sm text-[var(--muted)]">No graded sales found</span>}
          </span>
          <span className="mt-2 block truncate text-xs text-[var(--muted)]">
            {opening === entry.id ? "Opening…" : `${MARKETS[entry.market]?.label ?? entry.market} · ${new Date(entry.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
          </span>
        </span>
      </button>
      {onStar && (
        <button type="button" onClick={() => onStar(entry)} aria-pressed={Boolean(entry.star)} aria-label={`Favourite ${entry.name} ${entry.number}`} className="absolute right-1.5 top-1.5 grid h-11 w-11 place-items-center rounded-full">
          <Star on={Boolean(entry.star)} size={24} />
        </button>
      )}
    </li>
  );
}

/** Brings a message into view when it appears: the button that caused it can be a long way below. */
function useShowMe<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => { ref.current?.scrollIntoView({ block: "center" }); }, []);
  return ref;
}

function ErrorNotice({ text }: { text: string }) {
  const ref = useShowMe<HTMLParagraphElement>();
  return <p ref={ref} role="alert" className="mt-4 rounded-2xl border-2 px-4 py-3 text-sm font-bold" style={{ background: "var(--bad-soft)", color: "var(--bad)", borderColor: "var(--bad)" }}>{text}</p>;
}

function LimitNotice({ text, title = "Search limit reached" }: { text: string; title?: string }) {
  const ref = useShowMe<HTMLDivElement>();
  return (
    <div ref={ref} role="alert" className="chunky mt-4 rounded-3xl bg-[var(--surface)] p-5 text-center">
      <Dog pose="sleep" className="mx-auto w-full max-w-[240px]" />
      <p className="font-display mt-3 text-2xl font-extrabold">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-[var(--muted)]">{text}</p>
    </div>
  );
}

/** allowance: what the account has left to check; null for testers, who aren't counted. */
export default function GradingTool({ isAdmin = false, allowance: given = null }: { isAdmin?: boolean; allowance?: Allowance | null }) {
  const [allowance, setAllowance] = useState(given);
  const isFree = allowance != null && !allowance.paid;
  function noteAllowance(response: Response) {
    const left = response.headers.get("x-allowance");
    if (left) setAllowance(JSON.parse(left) as Allowance);
  }
  const [marketId, setMarketId] = useState<MarketId>("us");
  const market = MARKETS[marketId];
  const [fx, setFx] = useState<{ rate: number; date: string } | null>(null);
  const money = (value: number) => fmt(value, market.symbol);
  const signed = (value: number) => `${value >= 0 ? "+" : "−"}${money(Math.abs(value))}`;
  // "£21 expected loss": the label already says it is a loss, so no minus sign.
  const headlineAmount = ({ amount, label }: { amount: number; label: string }) => label.startsWith("expected loss") ? money(Math.abs(amount)) : signed(amount);
  /** A TCGplayer US price in the chosen market's currency, or null when it can't be converted. */
  const localRaw = (rawUsd: number | null | undefined) => {
    if (rawUsd == null) return null;
    if (market.currency === "USD") return rawUsd;
    return fx ? Math.round(rawUsd * fx.rate * 100) / 100 : null;
  };
  const rawLabel = (rawUsd: number | null | undefined) => {
    const local = localRaw(rawUsd);
    if (rawUsd == null || local == null) return null;
    return market.currency === "USD" ? money(local) : `≈${money(local)}`;
  };
  const [game, setGame] = useState<Game>("pokemon");
  const [query, setQuery] = useState("");
  const [cards, setCards] = useState<CardResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [card, setCard] = useState<CardResult | null>(null);
  const [versionKey, setVersionKey] = useState("");
  const [language, setLanguage] = useState<Language>("english");
  const [customText, setCustomText] = useState("");
  const [customOpen, setCustomOpen] = useState(false);
  // PSA population for the selected version (CompsAPI), fetched on request.
  const [pop, setPop] = useState<{ forKey: string; loading: boolean; result: PopulationResult | null; error: string; done: boolean } | null>(null);
  const [sales, setSales] = useState<PriceResult | null>(null);
  // Which card a price search is running for, so going back and picking another
  // card neither shows its loading screen nor receives its prices.
  const [pricingKey, setPricingKey] = useState("");
  const cardKey = card ? [card.id, versionKey, language, marketId].join("|") : "";
  const pricing = pricingKey !== "" && pricingKey === cardKey;
  const cardKeyNow = useRef(cardKey);
  useEffect(() => { cardKeyNow.current = cardKey; }, [cardKey]);
  const [pricingSeconds, setPricingSeconds] = useState(0);
  const [numbersOpen, setNumbersOpen] = useState(true);
  const [error, setError] = useState("");
  // The message from a search-limit refusal, so it shows as "come back later" and not as a fault.
  const [limitText, setLimitText] = useState("");

  const [rawCost, setRawCost] = useState("");
  /** Where the ungraded value came from; eBay's raw median replaces TCGplayer's unless the user typed one. */
  const [rawSource, setRawSource] = useState<"tcgplayer" | "ebay" | "user" | null>(null);
  const [sellFeePct, setSellFeePct] = useState("13");
  const [gradingCost, setGradingCost] = useState<Partial<Record<Company, string>>>({});
  const [oddsText, setOddsText] = useState<Record<OddsGrade, string>>(EMPTY_ODDS);

  const [batch, setBatch] = useState<BatchItem[]>([]);
  const [batchRows, setBatchRows] = useState<BatchRow[] | null>(null);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchError, setBatchError] = useState("");

  // Your checks: every priced card is saved to the account, newest first.
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);
  const [historyAll, setHistoryAll] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [opening, setOpening] = useState("");
  const loadHistory = () => fetch("/api/history").then((r) => r.ok ? r.json() : null)
    .then((d) => { if (Array.isArray(d?.entries)) setHistory(d.entries); }).catch(() => {});
  useEffect(() => { loadHistory(); }, []);

  // Saved per-viewer preferences load once after mount (the server has no localStorage).
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    if (restored) return;
    const costs = readJson<{ sellFeePct?: number; gradingCost?: Record<string, number | null> }>(COST_STORAGE_KEY);
    const odds = readJson<Record<OddsGrade, string>>(ODDS_STORAGE_KEY);
    const saved = readJson<BatchItem[]>(BATCH_STORAGE_KEY);
    const savedMarket = readJson<MarketId>(MARKET_STORAGE_KEY);
    // One frame later so the eslint rule's "setState in effect" cascade warning
    // doesn't apply; this is a deliberate hydrate-from-storage step.
    const frame = requestAnimationFrame(() => {
      if (costs) {
        setSellFeePct(String(costs.sellFeePct ?? 13));
        setGradingCost(Object.fromEntries(Object.entries(costs.gradingCost ?? {}).map(([k, v]) => [k, v == null ? "" : String(v)])));
      }
      if (odds) setOddsText({ ...EMPTY_ODDS, ...odds });
      if (Array.isArray(saved)) setBatch(saved.slice(0, BATCH_MAX));
      if (savedMarket === "uk" || savedMarket === "us") setMarketId(savedMarket);
      setRestored(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [restored]);

  useEffect(() => {
    if (!restored) return;
    writeJson(COST_STORAGE_KEY, {
      sellFeePct: Number(sellFeePct) || 0,
      gradingCost: Object.fromEntries(Object.entries(gradingCost).map(([k, v]) => [k, numberOrNull(v ?? "")])),
    });
  }, [restored, sellFeePct, gradingCost]);
  useEffect(() => { if (restored) writeJson(ODDS_STORAGE_KEY, oddsText); }, [restored, oddsText]);
  useEffect(() => { if (restored) writeJson(BATCH_STORAGE_KEY, batch); }, [restored, batch]);
  useEffect(() => { if (restored) writeJson(MARKET_STORAGE_KEY, marketId); }, [restored, marketId]);
  // UK: fetch today's USD->GBP rate once, to convert TCGplayer's US prices.
  useEffect(() => {
    if (marketId !== "uk" || fx) return;
    let cancelled = false;
    fetch("/api/fx").then((r) => r.json()).then((d) => { if (!cancelled && d?.usdToGbp) setFx(d.usdToGbp); }).catch(() => {});
    return () => { cancelled = true; };
  }, [marketId, fx]);

  function chooseMarket(next: MarketId) {
    if (next === marketId) return;
    setMarketId(next);
    // Prices from different markets are never mixed.
    setSales(null);
    setBatchRows(null);
    setRawCost("");
  }

  async function search(event: React.FormEvent) {
    event.preventDefault();
    if (query.trim().length < 2) return;
    setSearching(true); setError(""); setCards(null); setCard(null); setSales(null);
    try {
      const response = await fetch(`/api/cards?game=${game}&q=${encodeURIComponent(query.trim())}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Search failed.");
      setCards(data.cards);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed.");
    } finally {
      setSearching(false);
    }
  }

  const view = card ? "card" : cards ? "results" : "home";
  const snap = { game, query, cards, card, versionKey, language, marketId, customText, customOpen, sales, savedAt, rawCost, rawSource };
  const back = useBackTrail({
    view, snap, hold: searching,
    blank: { view: "home", scroll: 0, snap: { ...snap, query: "", cards: null, card: null, versionKey: "", language: "english", customText: "", customOpen: false, sales: null, savedAt: null, rawCost: "", rawSource: null } },
    restore: (to: typeof snap) => {
      setGame(to.game); setQuery(to.query); setCards(to.cards); setCard(to.card); setVersionKey(to.versionKey);
      setLanguage(to.language); setMarketId(to.marketId); setCustomText(to.customText); setCustomOpen(to.customOpen);
      setSales(to.sales); setSavedAt(to.savedAt); setRawCost(to.rawCost); setRawSource(to.rawSource); setError("");
    },
  });
  function backToSearch() {
    if (back.backTo("home")) return;
    setCard(null); setCards(null); setSales(null); setQuery(""); setError("");
    window.scrollTo(0, 0);
  }
  function backToResults() {
    if (back.backTo("results")) return;
    setCard(null); setSales(null); setError("");
    window.scrollTo(0, 0);
  }

  function pickCard(next: CardResult, version: CardVersion | undefined = next.versions[0]) {
    back.rememberScroll();
    window.scrollTo(0, 0);
    setCard(next);
    setSales(null);
    setError("");
    setCustomOpen(false);
    setCustomText("");
    setVersionKey(version?.key ?? "");
    const local = language === "english" ? localRaw(version?.rawMarketUsd) : null;
    setRawCost(local != null ? String(local) : "");
    setRawSource(local != null ? "tcgplayer" : null);
  }

  function pickVersion(version: CardVersion) {
    setVersionKey(version.key);
    setSales(null);
    setCustomOpen(false);
    const local = language === "english" ? localRaw(version.rawMarketUsd) : null;
    setRawCost(local != null ? String(local) : "");
    setRawSource(local != null ? "tcgplayer" : null);
  }

  const typedVersion = card && customOpen ? customVersion(card.id, customText, card.game) : null;
  function applyTypedVersion() {
    if (!typedVersion) return;
    setVersionKey(typedVersion.key);
    setSales(null);
    setRawCost("");
  }

  useEffect(() => {
    if (!pricing) return;
    const started = Date.now();
    const timer = setInterval(() => setPricingSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [pricing]);

  async function getPrices() {
    if (!card || !versionKey || oddsBroken) return;
    const key = cardKey;
    setPricingKey(key); setPricingSeconds(0); setError(""); setSales(null);
    try {
      const response = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ game: card.game, versionKey, language, market: marketId }),
      });
      const data = await response.json();
      noteAllowance(response);
      if (response.status === 429) setLimitText(data.error ?? "");
      if (!response.ok) throw new Error(data.error ?? "Price search failed.");
      loadHistory();
      // They've moved on to something else: it's waiting for them in Your checks.
      if (cardKeyNow.current !== key) return;
      setSales(data);
      setSavedAt(null);
      const raw = (data as PriceResult).raw;
      const rawMedian = raw?.check.ok ? raw.median : null;
      if (rawMedian != null && rawSource !== "user") {
        setRawCost(String(rawMedian));
        setRawSource("ebay");
      }
      // Numbers already set: fold them away so the answer is what you see.
      if (oddsAreUsable(toOdds(oddsText)) && Object.values(gradingCost).some((v) => numberOrNull(v ?? "") != null)) setNumbersOpen(false);
    } catch (err) {
      if (cardKeyNow.current === key) setError(err instanceof Error ? err.message : "Price search failed.");
    } finally {
      setPricingKey((running) => running === key ? "" : running);
    }
  }

  async function openSaved(entry: HistoryEntry) {
    setOpening(entry.id); setError("");
    try {
      const response = await fetch(`/api/history?id=${encodeURIComponent(entry.id)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Couldn't open that check.");
      const result = data as PriceResult;
      back.rememberScroll();
      setGame(result.card.game);
      setLanguage(result.language);
      setMarketId(result.market);
      setCards(null);
      setCard(result.card);
      setVersionKey(result.version.key);
      setCustomOpen(false);
      setSales(result);
      setSavedAt(entry.at);
      const rawMedian = result.raw?.check.ok ? result.raw.median : null;
      const local = result.language === "english" ? localRaw(result.version.rawMarketUsd) : null;
      setRawCost(rawMedian != null ? String(rawMedian) : local != null ? String(local) : "");
      setRawSource(rawMedian != null ? "ebay" : local != null ? "tcgplayer" : null);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't open that check.");
    } finally {
      setOpening("");
    }
  }

  async function clearSaved() {
    if (!window.confirm(`Delete all your saved checks?${favourites.length ? " Your favourites stay." : ""} This can't be undone.`)) return;
    await fetch("/api/history", { method: "DELETE" }).catch(() => {});
    setHistory(favourites);
  }

  const favourites = (history ?? []).filter((e) => e.star);
  const others = (history ?? []).filter((e) => !e.star);
  // The saved check for the result on screen, so it can be starred from there.
  const shown = sales && history?.find((e) => e.versionKey === sales.version.key && e.language === sales.language && e.market === sales.market);

  async function toggleStar(entry: HistoryEntry) {
    const star = !entry.star;
    const show = (on: boolean) => setHistory((list) => list && list.map((e) => (e.id === entry.id ? { ...e, star: on } : e)));
    setError(""); show(star);
    try {
      const response = await fetch("/api/history", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: entry.id, star }) });
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error);
    } catch (err) {
      show(!star);
      setError((err instanceof Error && err.message) || "Couldn't save that. Try again.");
    }
  }

  // One Piece versions have their own artwork (parallel, promo...), so each
  // gets its own tile; Pokémon prints share one image, so one tile per card.
  const resultTiles = useMemo(() => (cards ?? []).flatMap((item) =>
    item.versions.some((v) => v.image)
      ? item.versions.map((version) => ({ item, version }))
      : [{ item, version: null as CardVersion | null }]), [cards]);

  const selectedVersion = card?.versions.find((v) => v.key === versionKey) ?? (typedVersion?.key === versionKey ? typedVersion : null);
  const inBatch = batch.some((item) => item.versionKey === versionKey && item.language === language);

  function addToBatch() {
    if (!card || !selectedVersion || inBatch || batch.length >= BATCH_MAX) return;
    setBatch((prev) => [...prev, {
      game: card.game, versionKey, language, cardName: card.name, number: card.number,
      versionLabel: selectedVersion.label,
      rawMarketUsd: numberOrNull(rawCost) ?? (language === "english" ? localRaw(selectedVersion.rawMarketUsd) : null),
      rawFromUser: rawSource === "user",
      condition: activePreset ?? "Looks clean",
      image: selectedVersion.image ?? card.image,
    }]);
    setBatchRows(null);
  }

  async function runBatch() {
    if (!batch.length) return;
    setBatchRunning(true); setBatchError(""); setBatchRows(null);
    try {
      const response = await fetch("/api/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: batch.map(({ game, versionKey, language }) => ({ game, versionKey, language, market: marketId })) }),
      });
      const data = await response.json();
      noteAllowance(response);
      if (response.status === 429) setLimitText(data.error ?? "");
      if (!response.ok) throw new Error(data.error ?? "Batch failed.");
      const results = data.results as Array<{ ok: true; result: PriceResult } | { ok: false; error: string }>;
      setBatchRows(batch.map((item, index) => ({ ...item, ...results[index] })));
    } catch (err) {
      setBatchError(err instanceof Error ? err.message : "Batch failed.");
    } finally {
      setBatchRunning(false);
    }
  }

  const gradeOdds = useMemo(() => toOdds(oddsText), [oddsText]);
  const oddsTotal = ODDS_GRADES.reduce((sum, grade) => sum + (numberOrNull(oddsText[grade]) ?? 0), 0);
  // Chances typed but not adding up to 100% give a misleading answer, so no
  // search runs and no call shows until they're fixed (or cleared).
  const oddsBroken = gradeOdds != null && !oddsAreUsable(gradeOdds);
  const oddsFixText = `Your grade chances add up to ${Math.round(oddsTotal)}%, not 100%. Fix them in step 3 (or pick a condition) first.`;

  const costs: CostInputs = useMemo(() => ({
    rawCost: numberOrNull(rawCost) ?? 0,
    sellFeePct: numberOrNull(sellFeePct) ?? 0,
    gradingCost: Object.fromEntries(Object.entries(gradingCost).map(([k, v]) => [k, numberOrNull(v ?? "")])),
    gradeOdds,
  }), [rawCost, sellFeePct, gradingCost, gradeOdds]);

  const advice = useMemo(() => (sales ? adviseOn(sales.buckets, costs) : null), [sales, costs]);
  // Grading costs can be entered before the lookup; any other company that
  // turns up in the sales gets its own box too.
  const costCompanies = useMemo(() => [...new Set<Company>(["PSA", "CGC", "BGS", ...(sales?.buckets.map((b) => b.company) ?? [])])], [sales]);
  const used = useMemo(() => sales?.listings.filter((l) => l.used) ?? [], [sales]);
  const excluded = sales?.listings.filter((l) => !l.used) ?? [];
  // eBay returns the newest 40 only; for a popular card that can be days, not 90.
  // One card per company: expected profit at the user's odds, else the best
  // plain grade. Sorted best first.
  const companyCards = useMemo(() => {
    if (!advice) return [];
    if (advice.expected.length) {
      return advice.expected.map((e) => ({ company: e.company, amount: e.expectedNet, basis: "expected per card at your odds", thin: e.thinPct >= 30 || e.coveredPct < 50 }));
    }
    const byCompany = new Map<Company, (typeof advice.outcomes)[number]>();
    for (const o of advice.outcomes) {
      if (o.label !== `${o.company} ${o.grade}`) continue;
      const current = byCompany.get(o.company);
      if (!current || (o.net ?? o.uplift) > (current.net ?? current.uplift)) byCompany.set(o.company, o);
    }
    return [...byCompany.values()]
      .map((o) => ({ company: o.company, amount: o.net ?? o.uplift, basis: `best case: if it gets ${o.label}`, thin: o.thin }))
      .sort((a, b) => b.amount - a.amount);
  }, [advice]);
  // The big three always get a card, so "no BGS card" never reads as "BGS not checked".
  const missingCompanies = useMemo(() => (["PSA", "CGC", "BGS"] as Company[]).filter((c) => !companyCards.some((card) => card.company === c)), [companyCards]);

  // The decision's company: what each outcome would look like with it.
  const focusCompany = advice?.headline.company ?? companyCards[0]?.company ?? null;
  const scenarios = useMemo(
    () => (sales && focusCompany ? scenariosFor(outcomesFor(sales.buckets, costs), costs, focusCompany) : []),
    [sales, costs, focusCompany],
  );
  const keepShare = 1 - Math.min(Math.max(costs.sellFeePct, 0), 100) / 100;
  const focusGradingCost = focusCompany ? (costs.gradingCost[focusCompany] ?? 0) : 0;
  // Grades grouped by company, in the same order as the cards.
  const gradeGroups = useMemo(() => {
    if (!advice) return [];
    const order = companyCards.map((c) => c.company);
    const groups = new Map<Company, typeof advice.outcomes>();
    for (const o of advice.outcomes) groups.set(o.company, [...(groups.get(o.company) ?? []), o]);
    return [...groups.entries()]
      .map(([company, rows]) => ({ company, rows, sales: rows.reduce((n, r) => n + r.count, 0) }))
      .sort((a, b) => (order.indexOf(a.company) + 99) % 99 - (order.indexOf(b.company) + 99) % 99);
  }, [advice, companyCards]);

  // The one warning worth showing up front: skip the legend for "few" and
  // the missing-cost reminder (the rows already say "before grading fee").
  const keyWarning = advice?.warnings.find((w) => !w.startsWith("*") && !w.startsWith("No grading cost entered")) ?? null;

  const span = useMemo(() => {
    const dates = used.map((l) => l.soldDate).filter((d): d is string => Boolean(d)).sort();
    if (dates.length < 2) return null;
    const days = Math.max(1, Math.round((Date.parse(dates[dates.length - 1]) - Date.parse(dates[0])) / 86_400_000));
    return { from: dates[0], to: dates[dates.length - 1], days };
  }, [used]);

  // PSA tier from the best plain-10 sale price (what you'd declare).
  // PSA's tier depends on the declared value: what a 10 would sell for.
  const psaTenMedian = useMemo(
    () => sales?.buckets.filter((b) => b.grade === 10 && b.label === `${b.company} 10`).sort((a, b) => b.median - a.median)[0]?.median ?? null,
    [sales],
  );
  const psaTier = psaTenMedian != null ? suggestPsaTier(psaTenMedian) : null;

  // Batch ranking: by expected profit at your odds, else by profit at a plain 10.
  // Binder mode: each card is judged with its own ungraded value and its own
  // condition, then sorted into what to grade and what to sell raw.
  const ranked = useMemo(() => {
    if (!batchRows) return null;
    return batchRows.map((row) => {
      const preset = ODDS_PRESETS.find((p) => p.name === row.condition) ?? ODDS_PRESETS[1];
      if (!row.ok) return { row, advice: null, group: "nodata" as BinderGroup, amount: null as number | null, preset, rawValue: row.rawMarketUsd, rawFrom: "typed" as "typed" | "eBay" | "TCGplayer" };
      const ebayRaw = row.result.raw?.check.ok ? row.result.raw.median : null;
      const rawValue = row.rawFromUser ? (row.rawMarketUsd ?? 0) : (ebayRaw ?? row.rawMarketUsd ?? 0);
      const itemCosts: CostInputs = { ...costs, rawCost: rawValue, gradeOdds: preset.odds };
      const itemAdvice = adviseOn(row.result.buckets, itemCosts);
      const { tone, amount } = itemAdvice.headline;
      const group: BinderGroup = amount == null ? "nodata" : amount <= 0 ? "raw" : tone === "thin" ? "maybe" : "grade";
      const rawFrom: "typed" | "eBay" | "TCGplayer" = row.rawFromUser ? "typed" : ebayRaw != null ? "eBay" : "TCGplayer";
      return { row, advice: itemAdvice, group, amount, preset, rawValue: rawValue || null, rawFrom };
    }).sort((a, b) => (b.amount ?? Number.NEGATIVE_INFINITY) - (a.amount ?? Number.NEGATIVE_INFINITY));
  }, [batchRows, costs]);
  const binderSummary = useMemo(() => {
    if (!ranked) return null;
    const toGrade = ranked.filter((r) => r.group === "grade" || r.group === "maybe");
    const fees = toGrade.reduce((sum, r) => {
      const company = r.advice?.headline.company;
      const fee = company ? costs.gradingCost[company] : null;
      return sum + (typeof fee === "number" ? fee : 0);
    }, 0);
    const feesMissing = toGrade.some((r) => {
      const company = r.advice?.headline.company;
      return !company || typeof costs.gradingCost[company] !== "number";
    });
    return {
      toGrade: toGrade.length,
      sure: ranked.filter((r) => r.group === "grade").length,
      raw: ranked.filter((r) => r.group === "raw").length,
      nodata: ranked.filter((r) => r.group === "nodata").length,
      profit: toGrade.reduce((sum, r) => sum + (r.amount ?? 0), 0),
      fees,
      feesMissing,
    };
  }, [ranked, costs]);

  const chip = (active: boolean, wrap = false) =>
    `${wrap ? "max-w-full text-left" : "whitespace-nowrap"} rounded-full border-2 px-3.5 py-1.5 text-sm font-bold transition ${active ? "border-[var(--ink)] bg-[var(--action)] text-white" : "border-[var(--ink)] bg-[var(--surface)] hover:bg-[var(--bg)]"}`;
  const input = "w-full rounded-xl border-2 border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-base outline-none focus:border-[var(--action)]";
  const button = "rounded-full border-2 border-[var(--ink)] bg-[var(--action)] px-5 py-2.5 font-extrabold text-white shadow-[3px_3px_0_var(--ink)] transition hover:brightness-110 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-60";
  const quiet = "rounded-full border-2 border-[var(--ink)] bg-[var(--surface)] px-4 py-2 text-sm font-bold transition hover:bg-[var(--bg)] disabled:opacity-60";
  const card$ = "rounded-3xl border-2 border-[var(--ink)] bg-[var(--surface)] p-4 sm:p-5";
  const toneColor = { good: "var(--good)", bad: "var(--bad)", thin: "var(--thin)" } as const;
  const toneSoft = { good: "var(--good-soft)", bad: "var(--bad-soft)", thin: "var(--thin-soft)" } as const;

  const activePreset = ODDS_PRESETS.find((preset) => ODDS_GRADES.every((g) => oddsText[g] === String(preset.odds[g])))?.name ?? null;
  const numbersSummary = [
    rawCost ? `raw ${money(numberOrNull(rawCost) ?? 0)}` : "raw cost not set",
    `fees ${sellFeePct || 0}%`,
    ...costCompanies.filter((c) => numberOrNull(gradingCost[c] ?? "") != null).map((c) => `${c} ${money(numberOrNull(gradingCost[c] ?? "") ?? 0)}`),
    gradeOdds && oddsAreUsable(gradeOdds) ? `odds ${ODDS_GRADES.map((g) => gradeOdds[g]).join("/")}` : "no odds",
  ].join(" · ");

  const loadPopulation = async (game: Game, key: string, lang: "english" | "japanese", apply: boolean) => {
    const popKey = `${key}|${lang}`;
    setPop({ forKey: popKey, loading: true, result: null, error: "", done: false });
    try {
      const response = await fetch("/api/population", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ game, versionKey: key, language: lang }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "PSA population lookup failed.");
      const found = data.result as PopulationResult | null;
      setPop({ forKey: popKey, loading: false, result: found, error: "", done: true });
      if (found && apply) setOddsText(Object.fromEntries(ODDS_GRADES.map((g) => [g, String(found.odds[g])])) as Record<OddsGrade, string>);
    } catch (err) {
      setPop({ forKey: popKey, loading: false, result: null, error: err instanceof Error ? err.message : "PSA population lookup failed.", done: true });
    }
  };

  const oddsEditor = (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-semibold">What condition is your card in?</p>
        <p className="text-xs" style={{ color: gradeOdds && !oddsAreUsable(gradeOdds) ? "var(--bad)" : "var(--muted)" }}>
          {gradeOdds ? `Total ${Math.round(oddsTotal)}%${oddsAreUsable(gradeOdds) ? "" : " — needs to add up to 100%"}` : "Optional"}
        </p>
      </div>
      <p className="mt-0.5 text-xs text-[var(--muted)]">
        Pick the one that fits. It sets how likely each grade is, so the result can give you one expected profit instead of a profit per grade.
      </p>
      <div className="mt-2 inline-flex w-full flex-wrap rounded-full border-2 border-[var(--ink)] bg-[var(--surface)] p-1 sm:w-auto" role="group" aria-label="Odds presets">
        {[...ODDS_PRESETS.map((p) => p.name), "Custom"].map((name) => {
          const active = name === "Custom" ? !activePreset && Boolean(gradeOdds) : activePreset === name;
          return (
            <button key={name} type="button" aria-pressed={active}
              className={`flex-1 rounded-full px-3 py-1.5 text-sm font-bold transition sm:flex-none ${active ? "bg-[var(--action)] text-white" : "hover:bg-[var(--bg)]"}`}
              onClick={() => {
                const preset = ODDS_PRESETS.find((p) => p.name === name);
                if (preset) setOddsText(Object.fromEntries(ODDS_GRADES.map((g) => [g, String(preset.odds[g])])) as Record<OddsGrade, string>);
              }}
              title={ODDS_PRESETS.find((p) => p.name === name)?.hint ?? "Type your own percentages below"}>
              {name}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 min-h-[1.25rem] text-xs">
        {activePreset ? ODDS_PRESETS.find((p) => p.name === activePreset)?.hint : gradeOdds ? "Your own odds. Each box is the % chance of that grade." : ""}
      </p>
      <p className="mt-2 text-xs font-semibold text-[var(--muted)]">Chance of each grade (%)</p>
      <div className="mt-1 grid grid-cols-4 gap-2">
        {ODDS_GRADES.map((grade) => (
          <label key={grade} className="text-sm">
            <span className="block text-xs text-[var(--muted)]">{grade === 7 ? "7 or lower" : `Grade ${grade}`}</span>
            <input className={input} inputMode="decimal" value={oddsText[grade]} placeholder="%"
              onChange={(e) => setOddsText((prev) => ({ ...prev, [grade]: e.target.value }))} />
          </label>
        ))}
      </div>
      {gradeOdds && <button type="button" className="mt-1 text-xs text-[var(--muted)] underline" onClick={() => setOddsText(EMPTY_ODDS)}>Clear odds</button>}
      {card && versionKey && !versionKey.includes("|custom:") && (() => {
        const popKey = `${versionKey}|${language}`;
        const current = pop?.forKey === popKey ? pop : null;
        const result = current?.result ?? null;
        return (
          <div className="mt-3 rounded-xl border border-[var(--line)] p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <span className="block font-semibold">Or use PSA&apos;s gem rate</span>
                <span className="block text-xs text-[var(--muted)]">How PSA has graded every copy sent in so far.</span>
              </span>
              <button type="button" className={quiet} disabled={current?.loading} onClick={() => {
                if (result) { setOddsText(Object.fromEntries(ODDS_GRADES.map((g) => [g, String(result.odds[g])])) as Record<OddsGrade, string>); return; }
                void loadPopulation(card.game, versionKey, language, true);
              }}>
                {current?.loading ? "Checking PSA…" : result ? "Use these odds" : "Use PSA gem rate"}
              </button>
            </div>
            {current?.error && <p className="mt-2 text-xs" style={{ color: "var(--bad)" }}>{current.error}</p>}
            {current?.done && !current.error && !result && (
              <p className="mt-2 text-xs text-[var(--muted)]">No PSA population found for exactly this version, so it wasn&apos;t used. Pick a condition instead.</p>
            )}
            {result && (
              <div className="mt-3 text-xs">
                <PopBar result={result} />
                <p className="mt-2">
                  PSA has graded <span className="font-semibold">{result.totalGraded.toLocaleString("en-GB")}</span> copies of{" "}
                  {result.card.url ? <a className="underline" href={result.card.url} target="_blank" rel="noreferrer">{result.card.set} #{result.card.number}{result.card.variety ? ` ${result.card.variety}` : ""}</a> : `${result.card.set} #${result.card.number}`}:{" "}
                  <span className="font-semibold">{result.odds[10]}% got a 10</span>, {result.odds[9]}% a 9, {result.odds[8]}% an 8, {result.odds[7]}% 7 or lower.
                </p>
                <p className="mt-1" style={{ color: "var(--thin)" }}>
                  These are the copies people chose to send in, usually their cleanest, so treat it as the best case for a clean card, not the odds for any copy.
                </p>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );

  const step = (n: number, title: string, done = false) => (
    <div className="mb-3 flex items-center gap-2.5">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold"
        style={{ background: done ? "var(--action)" : "var(--sun)", color: done ? "#fff" : "var(--sun-fg)", border: "2px solid var(--ink)" }}>
        {done ? "✓" : n}
      </span>
      <h2 className="text-lg font-extrabold">{title}</h2>
    </div>
  );

  return (
    <main className={`mx-auto w-full max-w-5xl px-4 py-6 ${card ? "sm:py-10" : "sm:py-8"}`}>
      <div className={card ? "" : "hero-band"}>
      <header className={`flex items-center gap-2.5 ${card ? "mb-6" : "mb-7 sm:mb-10"}`}>
        <BrandMark size={38} />
        {card ? (
          <h1 className="font-display text-xl font-extrabold tracking-tight max-[359px]:sr-only sm:text-2xl"><button type="button" onClick={backToSearch}>Slabrador</button></h1>
        ) : (
          <p className="font-display text-xl font-extrabold tracking-tight max-[359px]:sr-only sm:text-2xl">Slabrador</p>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          <Link href="/how-it-works" className="rounded-full border-2 border-[var(--ink)] bg-[var(--surface)] px-3 py-1 text-xs font-extrabold text-[var(--fg)] sm:text-sm">How it works</Link>
          {isAdmin && <a href="/admin" className="text-sm font-bold underline">Admin</a>}
          <UserButton />
        </div>
      </header>

      {!card && <Hero />}
      </div>

      {card && (
        <button type="button" onClick={cards ? backToResults : backToSearch} className={`${quiet} mb-4`}>← {cards ? "Back to results" : "Back to search"}</button>
      )}

      <section className={`${card$} relative ${card ? "" : "shadow-[6px_6px_0_var(--ink)] sm:p-7"}`}>
        <div className="flex flex-wrap items-start justify-between gap-x-4">
          {step(1, "Find your card", Boolean(card))}
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-[var(--muted)]">Prices from</span>
            {(["us", "uk"] as const).map((id) => (
              <button key={id} type="button" className={chip(marketId === id)} onClick={() => chooseMarket(id)} aria-pressed={marketId === id}>
                {MARKETS[id].label.split(" · ")[0]}<span className="hidden sm:inline"> · {MARKETS[id].label.split(" · ")[1]}</span> ({MARKETS[id].symbol})
              </button>
            ))}
          </div>
        </div>
        <form onSubmit={search} className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex gap-2">
            <button type="button" className={chip(game === "pokemon")} onClick={() => { if (game === "pokemon") return; setGame("pokemon"); setCards(null); setCard(null); setSales(null); setLanguage("english"); }}>Pokémon</button>
            <button type="button" className={chip(game === "onepiece")} onClick={() => { if (game === "onepiece") return; setGame("onepiece"); setCards(null); setCard(null); setSales(null); }}>One Piece</button>
          </div>
          <input className={card ? input : `${input} !rounded-2xl !border-[var(--ink)] !px-4 !py-3.5 sm:!text-lg`} value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder={game === "pokemon" ? "Name or number, e.g. Charizard 4/102" : "Name or number, e.g. OP01-120"} aria-label="Card name or number" />
          <button type="submit" disabled={searching} className={card ? button : `${button} !px-8 !py-3.5 text-lg`}>{searching ? "Searching…" : "Search"}</button>
        </form>
        {!card && allowance && (
          <p className="mt-3 text-sm text-[var(--muted)]">
            <strong className="text-[var(--fg)]">{leftText(allowance)}.</strong> {resetText(allowance)} {isFree && <Link href="/redeem" className="font-bold underline">Got a beta code?</Link>}
          </p>
        )}
        {!card && !isFree && <p className="mt-3 text-sm text-[var(--muted)]">Got a pile of cards? <Link href="/import" className="font-bold text-[var(--fg)] underline">Import a list</Link> from Excel, CSV or a paste.</p>}

        {cards && !card && (
          <div className="mt-4">
            {cards.length === 0 ? (
              <p className="text-[var(--muted)]">No cards found. Try just the name, or the card number.</p>
            ) : (
              <>
                <p className="mb-2 text-sm text-[var(--muted)]">
                  {resultTiles.length > TILE_LIMIT
                    ? `Showing ${TILE_LIMIT} of ${resultTiles.length}. Type the number printed on your card (e.g. OP05-119) to see just its versions.`
                    : `${resultTiles.length} result${resultTiles.length === 1 ? "" : "s"}. Tap the one that looks like your card.`}
                </p>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {resultTiles.slice(0, TILE_LIMIT).map(({ item, version }) => (
                    <li key={`${item.game}-${version?.key ?? item.id}`}>
                      <button type="button" onClick={() => pickCard(item, version ?? undefined)} className="flex h-full w-full flex-col rounded-2xl border-2 border-[var(--ink)] bg-[var(--surface)] p-2 text-left transition hover:-translate-y-0.5 hover:shadow-[4px_4px_0_var(--ink)]">
                        {(version?.image ?? item.image) && <img src={(version?.image ?? item.image) as string} alt="" loading="lazy" className="mx-auto aspect-[63/88] w-full rounded-lg object-contain" />}
                        {version?.image === "" && <span className="mx-auto flex aspect-[63/88] w-full items-center justify-center rounded-lg border-2 border-dashed border-[var(--line)] p-3 text-center text-xs text-[var(--muted)]">No picture of this version yet</span>}
                        <span className="font-display mt-2 block text-sm font-extrabold leading-tight">{item.name}</span>
                        {version && <span className="mt-1 block self-start rounded-full px-2 py-0.5 text-[11px] font-extrabold leading-snug text-white" style={{ background: "var(--action)" }}>{version.label}</span>}
                        <span className="block text-xs text-[var(--muted)]">{item.number} · {item.setName}</span>
                        {rawLabel(version?.rawMarketUsd) && (
                          <span className="mt-auto block pt-2">
                            <span className="flex items-baseline justify-between gap-2 rounded-xl px-2 py-1.5" style={{ background: "var(--good-soft)" }}>
                              <span className="font-display text-base font-extrabold tabular-nums" style={{ color: "var(--good)" }}>{rawLabel(version?.rawMarketUsd)}</span>
                              <span className="text-[11px] font-medium text-[var(--muted)]">ungraded</span>
                            </span>
                          </span>
                        )}
                        {!version && item.versions.length > 1 && <span className="block text-xs text-[var(--muted)]">{item.versions.length} versions</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </section>

      {!card && favourites.length > 0 && (
        <section className="mt-10">
          <h2 className="text-2xl font-extrabold">Favourites</h2>
          <p className="mb-4 mt-1 text-sm text-[var(--muted)]">These stay here until you take them off. Open one and tap &ldquo;Get prices again&rdquo; to update it.</p>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {favourites.map((entry) => <SavedCard key={entry.id} entry={entry} opening={opening} onOpen={openSaved} onStar={toggleStar} />)}
          </ul>
        </section>
      )}

      {!card && others.length > 0 && (
        <section className="mt-10">
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <h2 className="text-2xl font-extrabold">Your checks</h2>
            <button type="button" onClick={clearSaved} className="text-xs font-bold text-[var(--muted)] underline">Clear all</button>
          </div>
          <p className="mb-4 text-sm text-[var(--muted)]">{isFree ? `The last ${FREE_HISTORY} cards you price are saved here.` : "Every card you price is saved here. Tap the star to keep one for good."} Opening one is free: it shows the sales as they were then.</p>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(historyAll ? others : others.slice(0, HISTORY_SHOWN)).map((entry) => <SavedCard key={entry.id} entry={entry} opening={opening} onOpen={openSaved} onStar={isFree ? null : toggleStar} />)}
          </ul>
          {others.length > HISTORY_SHOWN && (
            <button type="button" onClick={() => setHistoryAll((v) => !v)} className="mt-4 text-sm font-bold underline">
              {historyAll ? "Show fewer" : `Show all ${others.length}`}
            </button>
          )}
        </section>
      )}

      {error && error === limitText && <LimitNotice text={error} title={!allowance || checksLeft(allowance) > 0 ? undefined : isFree ? "That's your free checks for this week" : "No checks left"} />}
      {error && error !== limitText && <ErrorNotice text={error} />}

      {card && (
        <section className={`${card$} mt-4`}>
          {step(2, "Pick the exact version", Boolean(sales))}
          <p className="-mt-1 mb-3 text-sm text-[var(--muted)]">
            The same card number comes in versions worth very different amounts. Tap the one that matches yours and check it against the picture. The price on each is what an ungraded copy sells for.
          </p>
          <div className="grid gap-5 sm:grid-cols-[260px_1fr]">
            <div className="flex flex-col items-center text-center sm:items-stretch sm:text-left">
              {(selectedVersion?.image ?? card.image) && (
                <div className="holo w-56 rounded-[18px] p-1.5 shadow-[0_14px_30px_rgba(29,27,58,0.22)] sm:w-full">
                  <img src={(selectedVersion?.image ?? card.image) as string} alt={`${card.name}${selectedVersion ? `, ${selectedVersion.label}` : ""}`} className="block w-full rounded-[13px]" />
                </div>
              )}
              <div className="mt-3">
                <p className="font-display text-2xl font-extrabold leading-tight sm:hidden">{card.name}</p>
                {selectedVersion && <span className="mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-extrabold text-white sm:hidden" style={{ background: "var(--action)" }}>{selectedVersion.label}</span>}
                <p className="mt-1 text-sm text-[var(--muted)] sm:hidden">{card.number} · {card.setName}{card.rarity ? ` · ${card.rarity}` : ""}</p>
              </div>
            </div>
            <div className="min-w-0">
              <p className="font-display hidden text-3xl font-extrabold leading-tight sm:block">{card.name}</p>
              <p className="hidden text-[var(--muted)] sm:block">{card.number} · {card.setName}{card.rarity ? ` · ${card.rarity}` : ""}</p>

              <p className="mt-4 text-sm font-semibold">Version</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {card.versions.map((version) => (
                  <button key={version.key} type="button" className={chip(version.key === versionKey, true)} onClick={() => pickVersion(version)}>
                    {version.label}{rawLabel(version.rawMarketUsd) ? <span className="opacity-75"> · {rawLabel(version.rawMarketUsd)}</span> : ""}
                  </button>
                ))}
                <button type="button" className={chip(customOpen)} onClick={() => setCustomOpen((open) => !open)}>Other version…</button>
              </div>
              {customOpen && (
                <div className="mt-2 rounded-xl border border-[var(--line)] p-3 text-sm">
                  <label className="block font-semibold">Type the version as sellers write it</label>
                  <div className="mt-1 flex gap-2">
                    <input className={input} value={customText} placeholder="e.g. Magazine Promo" maxLength={40}
                      onChange={(e) => { setCustomText(e.target.value); setSales(null); }}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyTypedVersion(); } }} />
                    <button type="button" className={quiet} disabled={!typedVersion} onClick={applyTypedVersion}>Use</button>
                  </div>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    For versions the card list doesn&apos;t have, like a Japanese magazine promo. Only graded sales whose title has every word you type are counted
                    {typedVersion?.key === versionKey ? `. Using: "${typedVersion.label}"` : ""}. No raw price is known for a typed version, so enter yours.
                  </p>
                </div>
              )}

              {card.game === "onepiece" && (
                <>
                  <p className="mt-4 text-sm font-semibold">Language</p>
                  <div className="mt-2 flex gap-2">
                    {(["english", "japanese"] as const).map((lang) => (
                      <button key={lang} type="button" className={chip(language === lang)} onClick={() => {
                        setLanguage(lang); setSales(null);
                        const local = lang === "english" ? localRaw(selectedVersion?.rawMarketUsd) : null;
                        setRawCost(local != null ? String(local) : "");
                      }}>
                        {lang === "english" ? "English" : "Japanese"}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      )}

      {card && (
        <section className={`${card$} mt-4`}>
          <details open={numbersOpen} onToggle={(e) => setNumbersOpen((e.currentTarget as HTMLDetailsElement).open)}>
            <summary className="flex cursor-pointer list-none items-start justify-between gap-3 [&::-webkit-details-marker]:hidden">
              <div className="min-w-0">
                {step(3, "Your costs and odds")}
                {!numbersOpen && <p className="-mt-1 truncate pl-10 text-sm text-[var(--muted)]">{numbersSummary}</p>}
                {numbersOpen && <p className="-mt-1 mb-3 text-sm text-[var(--muted)]">All optional. Fill in what you know, then get prices. Empty grading costs are treated as $0, and you can change anything after the result appears.</p>}
              </div>
              <span className="mt-1 shrink-0 text-sm text-[var(--muted)] underline">{numbersOpen ? "Hide" : "Edit"}</span>
            </summary>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-sm">
                <span className="block font-semibold">Ungraded value ({market.currency})</span>
                <input className={input} inputMode="decimal" value={rawCost} onChange={(e) => { setRawCost(e.target.value); setRawSource("user"); }} placeholder="e.g. 25" />
                <span className="text-xs text-[var(--muted)]">
                  What you could sell it for as it is. Grading only pays if it beats this.{" "}
                  {rawSource === "ebay" && sales?.raw?.median != null
                    ? `Typical eBay ${MARKETS[sales.market].site} sold price for a near-mint ungraded copy: the median of ${sales.raw.count} sales (${money(sales.raw.low ?? 0)}–${money(sales.raw.high ?? 0)}), listed under "Ungraded sales" below.`
                    : rawSource === "user" ? "Your own value." : selectedVersion?.rawMarketUsd != null && language === "english"
                    ? market.currency === "USD"
                      ? `Filled in from TCGplayer (${usd(selectedVersion.rawMarketUsd)}).`
                      : fx
                        ? `Converted from TCGplayer's US price (${usd(selectedVersion.rawMarketUsd)}) at the ECB rate of ${fx.date}. UK prices can differ, so check it.`
                        : `TCGplayer's US price is ${usd(selectedVersion.rawMarketUsd)}; the exchange rate isn't available, so enter your £ value.`
                    : sales?.raw && sales.raw.median == null ? `Too few ungraded eBay sales (${sales.raw.count}) to price it, so enter your own.` : "No market price known for this version, so enter your own."}
                  {sales?.raw?.median != null && !sales.raw.check.ok && rawSource !== "user" && (
                    <span className="mt-1 block font-medium" style={{ color: "var(--thin)" }}>
                      Not using eBay&apos;s ungraded median ({money(sales.raw.median)} from {sales.raw.count} sales): it looks wrong, {sales.raw.check.why}. Check &ldquo;Ungraded sales&rdquo; below.
                    </span>
                  )}
                </span>
              </label>
              <label className="text-sm">
                <span className="block font-semibold">Selling fees %</span>
                <input className={input} inputMode="decimal" value={sellFeePct} onChange={(e) => setSellFeePct(e.target.value)} />
                <span className="text-xs text-[var(--muted)]">What eBay and payments take when you sell the slab. 13% is typical.</span>
              </label>
              {costCompanies.map((company) => (
                <label key={company} className="text-sm">
                  <span className="block font-semibold">{company} grading cost</span>
                  <input className={input} inputMode="decimal" value={gradingCost[company] ?? ""} placeholder="Fee + postage, per card"
                    onChange={(e) => setGradingCost((prev) => ({ ...prev, [company]: e.target.value }))} />
                  {company === "PSA" && (() => {
                    if (psaTenMedian != null && !psaTier) {
                      return (
                        <span className="text-xs text-[var(--muted)]">
                          A PSA 10 of this card sells for over $1,500 in the US, so it needs one of PSA&apos;s higher tiers. Check the price on <a className="underline" href={PSA_PRICES_URL} target="_blank" rel="noreferrer">PSA&apos;s site</a>, then add postage.
                        </span>
                      );
                    }
                    const tier = psaTier ?? PSA_TIERS[0];
                    return (
                      <span className="text-xs text-[var(--muted)]">
                        {market.currency !== "USD" && "PSA's US price list (UK submissions are priced differently, so enter what you pay in £): "}
                        {psaTier ? `For this card's value, PSA ${tier.name} fits` : `PSA's cheapest open tier is ${tier.name} (cards worth up to ${usd(tier.maxDeclaredUsd)})`}: {usd(tier.feeUsd)} + postage, about {tier.turnaround[0]}–{tier.turnaround[1]} business days (PSA, checked {FEES_CHECKED}).{" "}
                        {market.currency === "USD" && <button type="button" className="underline" onClick={() => setGradingCost((prev) => ({ ...prev, PSA: String(tier.feeUsd) }))}>Use {usd(tier.feeUsd)}</button>}
                      </span>
                    );
                  })()}
                  {GRADER_GUIDES[company] && (() => {
                    const guide = GRADER_GUIDES[company]!;
                    return (
                      <span className="text-xs text-[var(--muted)]">
                        Cheapest tiers reportedly {usd(guide.entryFeeUsd[0])}–{usd(guide.entryFeeUsd[1])} per card (US prices), roughly {guide.turnaround[0]}–{guide.turnaround[1]} working days ({guide.note}). Guides disagree, so check today&apos;s price on <a className="underline" href={guide.pricesUrl} target="_blank" rel="noreferrer">{company}&apos;s site</a>, then add postage.
                      </span>
                    );
                  })()}
                </label>
              ))}
            </div>
            <div className="mt-4 border-t border-[var(--line)] pt-4">{oddsEditor}</div>
          </details>

          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-4">
            <button type="button" onClick={getPrices} disabled={pricing || !versionKey || oddsBroken} className={button}>
              {sales ? "Get prices again" : "Get graded sold prices"}
            </button>
            {oddsBroken && <p role="alert" className="w-full text-sm font-bold" style={{ color: "var(--bad)" }}>{oddsFixText}</p>}
            {!isFree && <button type="button" onClick={addToBatch} disabled={!versionKey || inBatch || batch.length >= BATCH_MAX} className={quiet}>
              {inBatch ? "In batch ✓" : batch.length >= BATCH_MAX ? `Batch full (${BATCH_MAX})` : "+ Add to batch"}
            </button>}
            {allowance && <span className="text-sm font-bold">{leftText(allowance)}</span>}
          </div>
          <p className="mt-2 text-xs text-[var(--muted)]">Searches eBay sold listings from the last 90 days. Grades with fewer than 3 recent sales also use older sales from eBay&apos;s sold history (up to 12 months), marked &ldquo;older sale&rdquo;. For US prices we also add Alt&apos;s record of the card (sales from eBay, Goldin, PWCC and more, marked &ldquo;via Alt&rdquo;) when we can confirm it&apos;s the same version. {allowance ? `A new card uses one of your checks. Checking it again within ${PRICE_DAYS} days is free.` : `Each new search uses one paid data request; prices are kept for ${PRICE_DAYS} days, so the same card is free until then.`}</p>
        </section>
      )}

      {pricing && (
        <section className={`${card$} mt-4 text-center`} role="status" aria-live="polite">
          <Dog pose="run" className="mx-auto w-full max-w-[280px]" />
          <div>
            <p className="font-display mt-3 text-2xl font-extrabold">Getting sold prices…</p>
            <p className="text-sm text-[var(--muted)]">
              Usually 30–60 seconds. {pricingSeconds}s so far.
              {pricingSeconds > 75 ? " Busy cards take longer; it gives up after 3 minutes." : " You can keep this tab open in the background."}
            </p>
          </div>
        </section>
      )}

      {sales && advice && !pricing && oddsBroken && (
        <p role="alert" className="mt-4 rounded-2xl border-2 px-4 py-3 text-sm font-bold" style={{ background: "var(--bad-soft)", color: "var(--bad)", borderColor: "var(--bad)" }}>
          {oddsFixText} Our call is hidden until then.
        </p>
      )}

      {sales && advice && !pricing && !oddsBroken && (
        <section className="mt-4 space-y-4">
          {savedAt && (
            <p className="rounded-2xl border-2 border-[var(--sun)] bg-[var(--surface)] px-4 py-3 text-sm">
              <strong>Saved check from {new Date(savedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.</strong>{" "}
              These are the sales as they were then. Tap &ldquo;Get prices again&rdquo; for the latest.
            </p>
          )}
          {(() => {
            const heroPopKey = `${sales.version.key}|${sales.language}`;
            const heroPop = pop?.forKey === heroPopKey ? pop : null;
            const canPop = !sales.version.key.includes("|custom:");
            const tone = advice.headline.tone;
            return (
              <div className="chunky rounded-3xl bg-[var(--surface)] p-5 sm:p-6">
                <Dog pose={verdictPose(advice.headline.amount)} className="float-right -mr-1 mb-1 ml-3 w-[116px] sm:w-[150px]" />
                <p className="text-sm font-extrabold" style={{ color: tone === "good" ? toneColor.good : tone === "bad" ? toneColor.bad : toneColor.thin }}>
                  Our call:
                </p>
                <p className="text-xs text-[var(--muted)]">Prices from {priceAge(sales.fetchedAt)}</p>
                {shown && (shown.star || !isFree) && (
                  <button type="button" onClick={() => toggleStar(shown)} aria-pressed={Boolean(shown.star)} className="mb-1 mt-2 inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--ink)] px-3 py-1.5 text-sm font-bold">
                    <Star on={Boolean(shown.star)} size={18} />{shown.star ? "Favourite" : "Add to favourites"}
                  </button>
                )}
                <p className={`mt-1 font-extrabold leading-tight tracking-tight sm:text-4xl ${advice.headline.action.length > 26 ? "text-2xl" : "text-3xl"}`}>
                  <span className="font-display">{advice.headline.action}</span>
                </p>
                {advice.headline.amount != null && (
                  <div className="clear-both mt-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1 rounded-2xl px-4 py-3" style={{ background: advice.headline.amount > 0 ? toneSoft.good : toneSoft.bad }}>
                    <span className="font-display text-4xl font-extrabold leading-none tabular-nums" style={{ color: advice.headline.amount > 0 ? toneColor.good : toneColor.bad }}>{headlineAmount({ ...advice.headline, amount: advice.headline.amount })}</span>
                    <span className="text-sm font-bold">{advice.headline.label}</span>
                  </div>
                )}
                {tone === "thin" && (
                  <p className="clear-both pt-2 text-sm font-bold" style={{ color: toneColor.thin }}>Few sales behind this. Treat it as a rough guide.</p>
                )}
                {canPop && (
                  <div className="mt-4 text-xs">
                    {heroPop?.result ? (
                      <PopBar result={heroPop.result} />
                    ) : heroPop?.loading ? (
                      <p className="text-[var(--muted)]">Checking PSA population…</p>
                    ) : heroPop?.done && !heroPop.error ? (
                      <p className="text-[var(--muted)]">No PSA population found for exactly this version.</p>
                    ) : (
                      <>
                        <button type="button" className="rounded-full border-2 border-[var(--ink)] px-4 py-2 text-sm font-extrabold shadow-[3px_3px_0_var(--ink)] transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-none" style={{ background: "var(--sun)", color: "var(--sun-fg)" }}
                          onClick={() => void loadPopulation(sales.card.game, sales.version.key, sales.language, false)}>
                          Show PSA gem rate
                        </button>
                        {heroPop?.error && <span className="mt-1 block" style={{ color: "var(--bad)" }}>{heroPop.error}</span>}
                      </>
                    )}
                  </div>
                )}
                <p className="mt-3 text-xs">
                  <Link href="/how-it-works" className="font-bold underline">How we work this out</Link>
                </p>
                <ShareButton
                  result={{
                    name: sales.card.name,
                    detail: [sales.card.setName, sales.card.number && `#${sales.card.number}`, sales.version.label, sales.language === "japanese" ? "Japanese" : ""].filter(Boolean).join(" · "),
                    action: advice.headline.action,
                    amount: advice.headline.amount != null ? headlineAmount({ ...advice.headline, amount: advice.headline.amount }) : "",
                    label: advice.headline.amount != null ? advice.headline.label : "",
                    tone,
                    image: sales.version.image ?? sales.card.image,
                  }}
                />
              </div>
            );
          })()}

          {focusCompany && scenarios.length > 0 && (
            <div className={card$}>
              <h2 className="text-lg font-bold">Sell it raw, or grade it?</h2>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border-2 border-[var(--ink)] bg-[var(--surface)] p-3">
                  <p className="text-sm font-extrabold text-[var(--muted)]">Sell raw now</p>
                  <p className="font-display mt-1 text-2xl font-extrabold tabular-nums">{costs.rawCost ? `~${money(costs.rawCost)}` : "?"}</p>
                  <p className="text-xs text-[var(--muted)]">{costs.rawCost ? (rawSource === "ebay" && sales?.raw ? `typical ungraded eBay sale (${sales.raw.count} sales), no waiting` : "its ungraded value, no waiting") : "enter the ungraded value in step 3"}</p>
                </div>
                {(() => {
                  const likely = scenarios.find((x) => x.kind === "likely")!;
                  const youGet = likely.salePrice * keepShare - focusGradingCost;
                  const better = youGet - costs.rawCost;
                  return (
                    <div className="rounded-2xl border-2 border-[var(--ink)] p-3" style={better > 0 ? { background: "var(--sun)", color: "var(--sun-fg)" } : { background: "var(--surface)" }}>
                      <p className="text-sm font-extrabold">Grade with {focusCompany}</p>
                      <p className="font-display mt-1 text-2xl font-extrabold tabular-nums">~{money(Math.max(0, youGet))}</p>
                      <p className="text-xs" style={{ opacity: 0.8 }}>
                        if it gets a {likely.grade === 7 ? "7 or lower" : likely.grade}: sells ~{money(likely.salePrice)}, minus fees{focusGradingCost ? ` and the ${money(focusGradingCost)} grading cost` : ""}.{waitText(focusCompany, likely.salePrice) ? ` Wait: ${waitText(focusCompany, likely.salePrice)}.` : " Plus the wait for grading."}
                      </p>
                      {costs.rawCost > 0 && (
                        <p className="mt-1.5 text-sm font-extrabold tabular-nums" style={{ color: better > 0 ? "#14603d" : toneColor.bad }}>
                          {better > 0 ? `${money(better)} more than selling raw` : `${money(Math.abs(better))} less than selling raw`}
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>

              <h3 className="mt-5 text-lg font-extrabold">What could happen with {focusCompany}</h3>
              <ul className="mt-2 space-y-2">
                {scenarios.map((x) => {
                  const title = { best: "Best case", likely: "Most likely", worst: "Worst case" }[x.kind];
                  const gradeText = x.grade === 7 ? "≤7" : String(x.grade);
                  return (
                    <li key={x.kind} className="flex items-center gap-3 rounded-2xl px-3 py-2.5" style={{ background: x.net > 0 ? toneSoft.good : toneSoft.bad }}>
                      <span className="w-[7.5rem] shrink-0">
                        <span className="font-display block whitespace-nowrap text-xl font-extrabold tabular-nums">
                          {focusCompany} {gradeText}
                        </span>
                        <span className="mt-0.5 block text-xs font-bold text-[var(--muted)]">
                          {title}{x.oddsPct ? ` · ${x.oddsPct}% chance` : ""}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1 text-xs text-[var(--muted)]">
                        {x.source === "sales" ? `sells ~${money(x.salePrice)}` : x.source === "other company" ? `no ${focusCompany} sales; ${x.label.replace(" (stand-in)", "")} sells ~${money(x.salePrice)}` : `no sales at this grade; assumed to sell at its ungraded value`}
                        {x.thin ? " · few sales" : ""}
                      </span>
                      <span className="shrink-0 text-right text-lg font-extrabold tabular-nums" style={{ color: x.net > 0 ? toneColor.good : toneColor.bad }}>{signed(x.net)}</span>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-xs text-[var(--muted)]">
                Profit compared with selling raw, after selling fees{focusGradingCost ? " and grading cost" : " (no grading cost entered)"}.{" "}
                {gradeOdds && oddsAreUsable(gradeOdds) ? "Chances come from the condition you picked in step 3." : "Pick your card's condition in step 3 to see chances and one expected profit."}
              </p>
              <a href="#why" className="mt-3 inline-block text-sm font-semibold underline">Compare all companies ↓</a>
            </div>
          )}

          <div id="why" className="scroll-mt-4 space-y-4">
            {(companyCards.length > 0 || missingCompanies.length > 0) && (
              <div className="grid gap-3 sm:grid-cols-3">
                {companyCards.map((c, index) => (
                  <div key={c.company} className={`rounded-3xl border-2 border-[var(--ink)] bg-[var(--surface)] p-4${index === 0 && c.amount > 0 ? " shadow-[4px_4px_0_var(--ink)]" : ""}`}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-display flex items-center gap-2 text-lg font-extrabold"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COMPANY_COLORS[c.company] ?? "var(--muted)" }} aria-hidden="true" />{c.company}</p>
                      {index === 0 && c.amount > 0 && <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: toneSoft.good, color: toneColor.good }}>Best pick</span>}
                      {c.thin && <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: toneSoft.thin, color: toneColor.thin }}>Few sales</span>}
                    </div>
                    <p className="font-display mt-1 text-2xl font-extrabold tabular-nums" style={{ color: c.amount > 0 ? toneColor.good : toneColor.bad }}>{signed(c.amount)}</p>
                    <p className="text-xs text-[var(--muted)]">{c.basis}</p>
                  </div>
                ))}
                {missingCompanies.map((company) => (
                  <div key={company} className="rounded-3xl border-2 border-dashed border-[var(--muted)] bg-[var(--surface)] p-4">
                    <p className="font-display text-lg font-extrabold">{company}</p>
                    <p className="mt-1 text-base font-extrabold text-[var(--muted)]">Not enough sales data</p>
                    <p className="text-xs text-[var(--muted)]">Checked, but no {company} sales of this version in the last 90 days.</p>
                  </div>
                ))}
              </div>
            )}

            {advice.outcomes.length > 0 && (
              <div className={card$}>
                <h2 className="text-lg font-bold">Sold prices by grade</h2>
                <p className="mt-0.5 text-sm text-[var(--muted)]">Tap a company to see what each grade sold for, and your profit after costs.</p>
                <div className="mt-3 space-y-2">
                  {gradeGroups.map((group, index) => (
                    <details key={group.company} open={index === 0} className="group rounded-2xl border-2 border-[var(--line)]">
                      <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
                        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: COMPANY_COLORS[group.company] ?? "var(--muted)" }} aria-hidden="true" />
                        <span className="font-semibold">{group.company}</span>
                        <span className="text-sm text-[var(--muted)]">{group.sales} sale{group.sales === 1 ? "" : "s"} · {group.rows.length} grade{group.rows.length === 1 ? "" : "s"}</span>
                        <span className="ml-auto text-[var(--muted)] transition group-open:rotate-180" aria-hidden="true">▾</span>
                      </summary>
                      <ul className="border-t border-[var(--line)]">
                        {group.rows.map((o) => {
                          const profit = o.net ?? o.uplift;
                          return (
                            <li key={o.label} className="flex items-center gap-3 border-b border-[var(--line)] px-3 py-2.5 last:border-0">
                              <span className="w-12 shrink-0">
                                <span className="inline-block rounded-md px-2 py-0.5 text-sm font-bold"
                                  style={{ background: profit > 0 ? toneSoft.good : toneSoft.bad, color: profit > 0 ? toneColor.good : toneColor.bad }}>
                                  {o.label.replace(`${o.company} `, "")}
                                </span>
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block font-semibold tabular-nums">{money(o.median)}</span>
                                <span className="block text-xs text-[var(--muted)]">
                                  {o.count} sale{o.count === 1 ? "" : "s"}{o.thin ? " · few" : ""}
                                  {o.low !== o.high ? ` · ${money(o.low)}–${money(o.high)}` : ""}
                                </span>
                              </span>
                              <span className="text-right">
                                <span className="block font-bold tabular-nums" style={{ color: profit > 0 ? toneColor.good : toneColor.bad }}>{signed(profit)}</span>
                                <span className="block text-xs text-[var(--muted)]">{o.net === null ? "before grading fee" : "profit"}</span>
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </details>
                  ))}
                </div>
              </div>
            )}

            {keyWarning && (
              <div className="rounded-2xl border-2 px-4 py-3 text-sm" style={{ background: toneSoft.thin, color: "var(--fg)", borderColor: "var(--thin)" }}>
                <span className="font-semibold" style={{ color: toneColor.thin }}>Good to know: </span>
                {keyWarning}
              </div>
            )}

            <details className={`${card$} group`}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                <span>
                  <span className="block font-semibold">More details</span>
                  <span className="block text-xs text-[var(--muted)]">How the numbers are worked out, comparisons and warnings</span>
                </span>
                <span className="text-[var(--muted)] transition group-open:rotate-180" aria-hidden="true">▾</span>
              </summary>
              <div className="mt-3 space-y-4 text-sm">
                <p>{advice.verdict}</p>
                {advice.breakEvenBy.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">At a glance</h3>
                    <div className="mt-2 grid gap-2 sm:grid-cols-3">
                      {[...advice.breakEvenBy]
                        .sort((a, b) => (advice.expected.find((e) => e.company === b.company)?.expectedNet ?? -Infinity) - (advice.expected.find((e) => e.company === a.company)?.expectedNet ?? -Infinity))
                        .map((b, index) => {
                          const exp = advice.expected.find((e) => e.company === b.company);
                          const top = index === 0 && exp != null && exp.expectedNet > 0;
                          return (
                            <div key={b.company} className="rounded-2xl border-2 p-3" style={{ borderColor: top ? toneColor.good : "var(--line)", background: top ? toneSoft.good : "transparent" }}>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold">{b.company}</span>
                                {top && <span className="rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: toneColor.good, color: "var(--bg)" }}>Best</span>}
                              </div>
                              {exp && (
                                <p className="mt-1">
                                  <span className="font-display text-2xl font-extrabold tabular-nums" style={{ color: exp.expectedNet > 0 ? toneColor.good : toneColor.bad }}>{signed(exp.expectedNet)}</span>
                                  <span className="ml-1 text-xs text-[var(--muted)]">expected</span>
                                </p>
                              )}
                              <p className="mt-2 text-xs text-[var(--muted)]">Lowest grade that makes money</p>
                              <p className="font-semibold" style={{ color: b.status === "makes-money" ? toneColor.good : b.status === "loses" ? toneColor.bad : "var(--muted)" }}>
                                {b.status === "makes-money" ? `${b.lowest}${b.profit != null ? ` (${signed(b.profit)})` : ""}` : b.status === "loses" ? "None — every grade loses" : "Too few sales to tell"}
                              </p>
                              {b.costMissing && <p className="mt-1 text-xs text-[var(--muted)]">Grading cost not entered</p>}
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
                {advice.warnings.length > 0 && (
                  <div className="rounded-2xl border-2 px-4 py-3" style={{ background: toneSoft.thin, borderColor: "var(--thin)" }}>
                    <h3 className="text-xs font-bold uppercase tracking-wide" style={{ color: toneColor.thin }}>Watch out</h3>
                    <ul className="mt-1.5 list-disc space-y-1 pl-5">
                      {advice.warnings.map((line) => <li key={line}>{line}</li>)}
                    </ul>
                  </div>
                )}
                {advice.expected.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">How the expected profit is worked out</h3>
                    <p className="mt-1 text-xs text-[var(--muted)]">Profit at each grade, weighted by its chance, then added up.</p>
                    <ul className="mt-2 space-y-3">
                      {advice.expected.map((e) => (
                        <li key={e.company}>
                          <span className="font-semibold">{e.company}: <span style={{ color: e.expectedNet > 0 ? toneColor.good : toneColor.bad }}>{signed(e.expectedNet)}</span> expected</span>
                          <ul className="mt-1 space-y-0.5 text-xs">
                            {e.used.map((u) => (
                              <li key={u.grade} className="flex justify-between gap-3">
                                <span>
                                  {u.oddsPct}% chance of {u.grade === 7 ? "7 or lower" : `a ${u.grade}`}
                                  <span className="text-[var(--muted)]">
                                    {u.source === "other company" ? ` · no ${e.company} sales, ${u.label.replace(" (stand-in)", "")} price used` : u.source === "raw value" ? " · no sales, ungraded value used" : ""}
                                    {u.thin ? " · few sales" : ""}
                                  </span>
                                </span>
                                <span className="shrink-0 font-semibold tabular-nums" style={{ color: u.net > 0 ? toneColor.good : toneColor.bad }}>{signed(u.net)}</span>
                              </li>
                            ))}
                          </ul>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {[["Same grade, different company", advice.sameGrade], ["Where a lower grade sells for more", advice.crossGrade]]
                  .filter(([, lines]) => (lines as string[]).length)
                  .map(([title, lines]) => (
                    <div key={title as string}>
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">{title as string}</h3>
                      <ul className="mt-1.5 list-disc space-y-1 pl-5">
                        {(lines as string[]).map((line) => <li key={line}>{line}</li>)}
                      </ul>
                    </div>
                  ))}
                {span && (
                  <p className="text-[var(--muted)]">
                    Sales used run from {span.from} to {span.to} ({span.days} day{span.days === 1 ? "" : "s"}).
                    {span.days < 30 ? " Only the newest listings are fetched, so for a card this busy the prices cover a short window, not 90 days." : ""}
                  </p>
                )}
                <p className="text-xs text-[var(--muted)]">
                  Profit = typical sold price − selling fees − ungraded value − grading cost. &ldquo;Few&rdquo; = under 3 sales, so one odd sale can swing it.
                  Sales over 3× or under ⅓ of the rest of their grade are left out (see Excluded listings).
                </p>
              </div>
            </details>
          </div>

          {([
            ["Sales used", `${used.length} graded eBay sales the prices are based on`, used, false],
            ["Excluded listings", `${excluded.length} left out, each with the reason`, excluded, true],
            ...(sales.raw ? [["Ungraded sales", sales.raw.median != null
              ? `${sales.raw.count} near-mint raw sales, median ${money(sales.raw.median)}; ${sales.raw.listings.length - sales.raw.count} left out with reasons`
              : `only ${sales.raw.count} usable raw sales, too few for a price`, sales.raw.listings, true] as const] : []),
          ] as const).map(([title, hint, items, showReason]) => (
            <details key={title} className={`${card$} group`}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                <span>
                  <span className="block font-semibold">{title} <span className="font-normal text-[var(--muted)]">({items.length})</span></span>
                  <span className="block text-xs text-[var(--muted)]">{hint}</span>
                </span>
                <span className="text-[var(--muted)] transition group-open:rotate-180" aria-hidden="true">▾</span>
              </summary>
              <ListingList items={[...items]} showReason={showReason} symbol={market.symbol} />
            </details>
          ))}
          <p className="px-1 text-xs text-[var(--muted)]">
            eBay search: <a className="underline" target="_blank" rel="noreferrer"
              href={`https://www.${MARKETS[sales.market ?? "us"].site}/sch/i.html?_nkw=${encodeURIComponent(sales.keyword)}&LH_Sold=1&LH_Complete=1`}>“{sales.keyword}”</a>
            {" "}· {sales.cached ? "cached result from" : "fetched"} {new Date(sales.fetchedAt).toLocaleString()}
            {" "}· {sales.historyCount} listing{sales.historyCount === 1 ? "" : "s"} on record
            {sales.quotaNote ? ` · ${sales.quotaNote}` : ""}
          </p>
          {sales.alt ? (
            <p className="px-1 text-xs text-[var(--muted)]">
              Also using Alt&apos;s sales record for{" "}
              {sales.alt.url ? <a className="underline" target="_blank" rel="noreferrer" href={sales.alt.url}>{sales.alt.name}</a> : sales.alt.name}
              {sales.alt.how === "sales"
                ? ` (checked: ${sales.alt.shared} of its sales are eBay sales we matched to this version)`
                : " (matched by name: the only Alt card for this version)"}
              . Sales seen on both are counted once.
            </p>
          ) : sales.altWhy ? (
            <p className="px-1 text-xs text-[var(--muted)]">Alt not used: {sales.altWhy}.</p>
          ) : null}
        </section>
      )}

      {!isFree && (batch.length > 0 || batchRows) && (
        <section className={`${card$} mt-8`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">Should I grade my binder? <span className="font-normal text-[var(--muted)]">({batch.length}/{BATCH_MAX})</span></h2>
              <p className="text-sm text-[var(--muted)]">Add cards with &ldquo;+ Add to batch&rdquo;, set each one&apos;s condition, then check them all at once.</p>
            </div>
            <div className="flex gap-2">
              <button type="button" className={quiet} onClick={() => { setBatch([]); setBatchRows(null); }} disabled={batchRunning}>Clear</button>
              <button type="button" className={button} onClick={runBatch} disabled={batchRunning || !batch.length}>
                {batchRunning ? "Checking all… (up to a few minutes)" : `Check all · ${batch.length} search${batch.length === 1 ? "" : "es"}`}
              </button>
            </div>
          </div>
          {batchError && batchError === limitText && <LimitNotice text={batchError} />}
          {batchError && batchError !== limitText && <p role="alert" className="mt-3 rounded-xl px-4 py-3 text-sm" style={{ background: "var(--bad-soft)", color: "var(--bad)" }}>{batchError}</p>}

          {!ranked && (
            <ul className="mt-3 divide-y divide-[var(--line)] rounded-xl border border-[var(--line)]">
              {batch.map((item, index) => (
                <li key={`${item.versionKey}-${item.language}`} className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm">
                  {item.image ? <img src={item.image} alt="" loading="lazy" className="h-14 w-10 shrink-0 rounded object-cover" /> : <span className="h-14 w-10 shrink-0 rounded border border-dashed border-[var(--line)]" aria-hidden="true" />}
                  <span className="min-w-0 flex-1 basis-40">
                    <span className="block font-semibold">{item.cardName}</span>
                    <span className="block text-xs text-[var(--muted)]">{item.number} · {item.versionLabel}{item.game === "onepiece" ? ` · ${item.language === "english" ? "EN" : "JP"}` : ""}</span>
                  </span>
                  <div className="flex w-full gap-3 pl-[3.25rem] sm:w-auto sm:pl-0">
                  <label className="text-xs">
                      <span className="block text-[var(--muted)]">Condition</span>
                    <select className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-sm" value={item.condition ?? "Looks clean"}
                      onChange={(e) => setBatch((prev) => prev.map((b, i) => (i === index ? { ...b, condition: e.target.value } : b)))}>
                      {ODDS_PRESETS.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
                    </select>
                  </label>
                    <label className="text-xs">
                      <span className="block text-[var(--muted)]">Ungraded $</span>
                    <input className="w-20 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-sm tabular-nums" inputMode="decimal"
                      value={item.rawMarketUsd ?? ""} placeholder="?"
                      onChange={(e) => setBatch((prev) => prev.map((b, i) => (i === index ? { ...b, rawMarketUsd: numberOrNull(e.target.value), rawFromUser: true } : b)))} />
                  </label>
                  </div>
                  <button type="button" className="ml-auto text-xs underline sm:ml-0" onClick={() => setBatch((prev) => prev.filter((b) => b !== item))}>remove</button>
                </li>
              ))}
            </ul>
          )}
          {!ranked && <p className="mt-2 text-xs text-[var(--muted)]">One search for every card not checked in the last {PRICE_DAYS} days. Grading costs come from step 3.</p>}

          {ranked && binderSummary && (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl p-3" style={{ background: toneSoft.good }}>
                  <p className="text-2xl font-extrabold" style={{ color: toneColor.good }}>{binderSummary.toGrade}</p>
                  <p className="text-xs font-semibold" style={{ color: toneColor.good }}>worth grading</p>
                </div>
                <div className="rounded-xl p-3" style={{ background: toneSoft.bad }}>
                  <p className="text-2xl font-extrabold" style={{ color: toneColor.bad }}>{binderSummary.raw}</p>
                  <p className="text-xs font-semibold" style={{ color: toneColor.bad }}>sell raw</p>
                </div>
                <div className="rounded-xl border border-[var(--line)] p-3">
                  <p className="text-2xl font-extrabold text-[var(--muted)]">{binderSummary.nodata}</p>
                  <p className="text-xs font-semibold text-[var(--muted)]">not enough data</p>
                </div>
              </div>
              {binderSummary.toGrade > 0 && (
                <p className="text-sm">
                  Grading the {binderSummary.toGrade} worth-it card{binderSummary.toGrade === 1 ? "" : "s"} should make about{" "}
                  <span className="font-bold" style={{ color: toneColor.good }}>{signed(binderSummary.profit)}</span> more than selling them raw
                  {binderSummary.fees > 0 ? `, after about ${money(binderSummary.fees)} in grading fees` : ""}
                  {binderSummary.feesMissing ? " (some grading costs aren't entered in step 3, so this is before those fees)" : ""}.
                  {binderSummary.toGrade > binderSummary.sure ? ` ${binderSummary.toGrade - binderSummary.sure} of them rest on few sales.` : ""}
                </p>
              )}

              {([["grade", "Grade these"], ["maybe", "Probably worth grading (few sales)"], ["raw", "Sell these raw"], ["nodata", "Not enough data"]] as const).map(([group, title]) => {
                const rows = ranked.filter((r) => r.group === group);
                if (!rows.length) return null;
                const color = group === "grade" ? toneColor.good : group === "maybe" ? toneColor.thin : group === "raw" ? toneColor.bad : "var(--muted)";
                return (
                  <div key={group}>
                    <h3 className="text-sm font-bold" style={{ color }}>{title} ({rows.length})</h3>
                    <ul className="mt-1.5 divide-y divide-[var(--line)] rounded-xl border border-[var(--line)]">
                      {rows.map((entry) => (
                        <li key={`${entry.row.versionKey}-${entry.row.language}`} className="flex items-center gap-3 px-3 py-2.5">
                          {entry.row.image ? <img src={entry.row.image} alt="" loading="lazy" className="h-14 w-10 shrink-0 rounded object-cover" /> : <span className="h-14 w-10 shrink-0 rounded border border-dashed border-[var(--line)]" aria-hidden="true" />}
                          <span className="min-w-0 flex-1">
                            <span className="block font-semibold leading-tight">{entry.row.cardName} <span className="font-normal text-[var(--muted)]">· {entry.row.versionLabel}</span></span>
                            <span className="block text-xs text-[var(--muted)]">
                              {entry.advice ? entry.advice.headline.action : entry.row.ok ? "" : (entry.row as { error: string }).error}
                              {" · "}{entry.preset.name}{entry.rawValue != null ? ` · ungraded ${money(entry.rawValue)} (${entry.rawFrom})` : " · no ungraded value"}
                            </span>
                          </span>
                          <span className="shrink-0 text-right">
                            <span className="block font-bold tabular-nums" style={{ color }}>{entry.amount != null ? signed(entry.amount) : "—"}</span>
                            {entry.row.ok && (
                              <button type="button" className="text-xs underline" onClick={() => {
                                const result = (entry.row as { result: PriceResult }).result;
                                const preset = entry.preset;
                                back.rememberScroll();
                                setCard(result.card); setVersionKey(result.version.key); setLanguage(result.language);
                                setRawCost(entry.row.rawMarketUsd != null ? String(entry.row.rawMarketUsd) : "");
                                setOddsText(Object.fromEntries(ODDS_GRADES.map((g) => [g, String(preset.odds[g])])) as Record<OddsGrade, string>);
                                setSales(result); setCards(null);
                                window.scrollTo({ top: 0, behavior: "smooth" });
                              }}>details</button>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
              <button type="button" className={quiet} onClick={() => setBatchRows(null)}>Edit the list</button>
            </div>
          )}
        </section>
      )}

      {card && sales && !pricing && <button type="button" onClick={backToSearch} className={`${quiet} mt-6`}>Check another card</button>}
    </main>
  );
}

function ListingList({ items, showReason = false, symbol }: { items: ListingVerdict[]; showReason?: boolean; symbol: string }) {
  const money = (value: number) => fmt(value, symbol);
  if (!items.length) return <p className="mt-2 text-sm text-[var(--muted)]">None.</p>;
  return (
    <ul className="mt-2 space-y-3 text-sm">
      {items.map((item, index) => (
        <li key={`${item.url}-${index}`} className="flex gap-3">
          {item.imageUrl ? (
            <a href={item.imageUrl.replace(/s-l\d+\./, "s-l1600.")} target="_blank" rel="noreferrer" className="shrink-0" aria-label="Open listing photo">
              <img src={item.imageUrl} alt="" loading="lazy" className="h-16 w-12 rounded border border-[var(--line)] object-cover" />
            </a>
          ) : (
            <span className="h-16 w-12 shrink-0 rounded border border-dashed border-[var(--line)]" aria-hidden="true" />
          )}
          <span className="min-w-0 break-words">
            <span className="font-semibold tabular-nums">{item.price != null ? money(item.price) : "—"}</span>
            {item.bestOffer ? <span className="text-xs text-[var(--muted)]"> (accepted offer)</span> : ""}
            {item.older ? <span className="ml-1 rounded-full px-1.5 py-0.5 text-[11px] font-bold" style={{ background: "var(--thin-soft)", color: "var(--thin)" }}>older sale</span> : ""}
            {item.converted ? <span className="ml-1 rounded-full px-1.5 py-0.5 text-[11px] font-bold" style={{ background: "var(--thin-soft)", color: "var(--thin)" }} title="Sold-history price given in US dollars; changed to pounds at the rate on the sale date">converted from $</span> : ""}
            {item.source === "Alt" ? <span className="ml-1 rounded-full px-1.5 py-0.5 text-[11px] font-bold" style={{ background: "var(--good-soft)", color: "var(--good)" }} title="From Alt's record of this card: the grade comes from Alt, not from the listing title">via Alt</span> : ""}
            {item.grade ? ` · ${item.grade.label}` : ""}{item.soldDate ? ` · ${item.soldDate}` : ""}{item.cert ? ` · cert ${item.cert}` : ""} ·{" "}
            {item.url ? <a href={item.url} target="_blank" rel="noreferrer" className="underline">{item.title}</a> : item.title}
            {item.altCardUrl ? <> · <a href={item.altCardUrl} target="_blank" rel="noreferrer" className="underline">Alt record</a></> : ""}
            {showReason && <span className="block text-xs text-[var(--muted)]">Excluded: {item.reason}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

const POP_COLORS: Record<OddsGrade, string> = { 10: "#3ddc84", 9: "#ffd23f", 8: "#ff8a65", 7: "#e2453a" };

/** PSA population as one bar: the share of copies at 10, 9, 8 and 7 or lower. */
function PopBar({ result }: { result: PopulationResult }) {
  const label = ODDS_GRADES.map((g) => `${g === 7 ? "7 or lower" : `PSA ${g}`} ${result.odds[g]}%`).join(", ");
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-extrabold">PSA gem rate: {result.odds[10]}% got a 10</span>
        <span className="text-[var(--muted)]">{result.totalGraded.toLocaleString("en-GB")} graded</span>
      </div>
      <div className="mt-1.5 flex h-4 gap-[3px] overflow-hidden rounded-full border-2 border-[var(--ink)]" role="img" aria-label={label}>
        {ODDS_GRADES.filter((g) => result.odds[g] > 0).map((g) => (
          <div key={g} style={{ flex: result.odds[g], background: POP_COLORS[g] }} />
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 font-bold">
        {ODDS_GRADES.map((g) => (
          <span key={g} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] border border-[var(--ink)]" style={{ background: POP_COLORS[g] }} aria-hidden="true" />
            {g === 7 ? "≤7" : g} · {result.odds[g]}%
          </span>
        ))}
      </div>
    </div>
  );
}
