"use client";
/* eslint-disable @next/next/no-img-element -- card images come from the card APIs' own CDNs */

import { UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import BrandMark from "@/components/BrandMark";
import Dog from "@/components/brand/Dog";
import type { ImportMatchResult } from "@/app/api/import/route";
import type { BatchItemResult } from "@/app/api/batch/route";
import { checksLeft, leftText, resetText, type Allowance } from "@/lib/plans";
import { oldest, priceAge } from "@/lib/priceAge";
import { csvCell, IMPORT_MATCH_CHUNK, IMPORT_MAX_LINES, parseFile, parsePasted, type ImportedList, type ImportLine } from "@/lib/importList";
import { importVerdict, type ImportVerdict } from "@/lib/importVerdict";
import type { GradeOdds } from "@/lib/tcgGrading/advice";
import type { GradeBucket } from "@/lib/tcgGrading/listings";
import type { LineMatch } from "@/lib/tcgGrading/importMatch";
import { MARKETS, type MarketId } from "@/lib/tcgGrading/market";

type Priced = { market: MarketId; psa: GradeBucket[]; raw: number | null; at: string } | { market: MarketId; error: string };
type Row = ImportLine & {
  id: number;
  /** Null while it's being matched. */
  match: LineMatch | null;
  /** The person (or a certain match) has settled which card this is. */
  confirmed: boolean;
};
type Saved = { rows: Row[]; priced: Record<string, Priced>; market: MarketId; condition: string };

const STORAGE_KEY = "slabrador-import";
const MAX_FILE_BYTES = 2_000_000;
const PSA_ODDS = "PSA's record";
const CONDITIONS: Record<string, GradeOdds> = {
  "Pack fresh": { 10: 60, 9: 30, 8: 10, 7: 0 },
  "Looks clean": { 10: 30, 9: 45, 8: 20, 7: 5 },
  Played: { 10: 5, 9: 30, 8: 40, 7: 25 },
};
const VERDICT_COLOR: Record<ImportVerdict["label"], string> = { Grade: "var(--good)", "Maybe grade": "var(--thin)", "Break even": "var(--muted)", "Sell raw": "var(--bad)", "Not enough data": "var(--muted)" };

const button = "rounded-full border-2 border-[var(--ink)] bg-[var(--action)] px-5 py-2.5 font-extrabold text-white shadow-[3px_3px_0_var(--ink)] transition hover:brightness-110 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-60";
const quiet = "rounded-full border-2 border-[var(--ink)] bg-[var(--surface)] px-4 py-2 text-sm font-bold transition hover:bg-[var(--bg)] disabled:opacity-60";
const panel = "rounded-3xl border-2 border-[var(--ink)] bg-[var(--surface)] p-4 sm:p-5";
const field = "max-w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-sm";

const read = <T,>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? "null") as T | null; } catch { return null; } };
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const cardOf = (row: Row) => row.match?.options[row.match.pick] ?? null;
const versionOf = (row: Row) => cardOf(row)?.versions.find((v) => v.key === row.match!.versionKey) ?? null;
const keyOf = (row: Row) => `${row.match?.versionKey}|${row.match?.language}`;

export default function ImportTool({ cardsPerDay, allowance: given = null }: { cardsPerDay: number; allowance?: Allowance | null }) {
  const [allowance, setAllowance] = useState(given);
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [priced, setPriced] = useState<Record<string, Priced>>({});
  const [market, setMarket] = useState<MarketId>("us");
  const [condition, setCondition] = useState("Looks clean");
  const [psaOdds, setPsaOdds] = useState<Record<string, GradeOdds | null>>({});
  const [usdToGbp, setUsdToGbp] = useState<number | null>(null);
  const [costs, setCosts] = useState<{ sellFeePct: number; psa: number | null }>({ sellFeePct: 13, psa: null });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<{ what: "match" | "price" | "odds"; done: number; total: number } | null>(null);
  const [restored, setRestored] = useState(false);
  const nextId = useRef(1);
  const stop = useRef(false);

  useEffect(() => {
    const saved = read<Saved>(STORAGE_KEY);
    const own = read<{ sellFeePct?: number; gradingCost?: Record<string, number | null> }>("tcg-grading-costs");
    const savedMarket = read<MarketId>("tcg-grading-market");
    const frame = requestAnimationFrame(() => {
      if (Array.isArray(saved?.rows) && saved.rows.length) {
        // A line still being matched when the page closed can be tried again.
        setRows(saved.rows); setPriced(saved.priced ?? {}); setMarket(saved.market ?? "us");
        if (saved.condition in CONDITIONS) setCondition(saved.condition);
        nextId.current = Math.max(...saved.rows.map((r) => r.id)) + 1;
      } else if (savedMarket === "us" || savedMarket === "uk") setMarket(savedMarket);
      setCosts({ sellFeePct: own?.sellFeePct ?? 13, psa: own?.gradingCost?.PSA ?? null });
      setRestored(true);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (!restored) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ rows, priced, market, condition } satisfies Saved)); } catch { /* storage full or blocked: the list still works until the tab closes */ }
  }, [restored, rows, priced, market, condition]);
  useEffect(() => {
    if (market !== "uk" || usdToGbp) return;
    fetch("/api/fx").then((r) => r.json()).then((d) => { if (d?.usdToGbp) setUsdToGbp(d.usdToGbp); }).catch(() => {});
  }, [market, usdToGbp]);

  const update = (id: number, change: Partial<Row>) => setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...change } : r)));

  async function matchRows(targets: Row[]) {
    setBusy({ what: "match", done: 0, total: targets.length }); setError("");
    const chunks: Row[][] = [];
    for (let i = 0; i < targets.length; i += IMPORT_MATCH_CHUNK) chunks.push(targets.slice(i, i + IMPORT_MATCH_CHUNK));
    const failed = (why: string): LineMatch => ({ status: "none", why, options: [], pick: 0, versionKey: "", language: "english" });
    await Promise.all([0, 1].map(async () => {
      for (let chunk = chunks.shift(); chunk; chunk = chunks.shift()) {
        let results: ImportMatchResult[];
        try {
          const response = await fetch("/api/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lines: chunk.map((r) => r.text) }) });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error);
          results = data.results;
        } catch (err) {
          results = chunk.map(() => ({ ok: false, error: err instanceof Error && err.message ? err.message : "Matching failed. Try this one again." }));
        }
        const byId = new Map(chunk.map((r, i) => [r.id, results[i]]));
        setRows((prev) => prev.map((r) => {
          const found = byId.get(r.id);
          if (!found) return r;
          const match = found.ok ? found.match : failed(found.error);
          return { ...r, match, confirmed: match.status === "sure" };
        }));
        setBusy((b) => b && { ...b, done: b.done + chunk.length });
      }
    }));
    setBusy(null);
  }

  function start(list: ImportedList) {
    if (!list.lines.length) { setError("No cards found in that. Put one card on each line, like \"Charizard 4/102\"."); return; }
    const next: Row[] = list.lines.map((line) => ({
      ...line, id: nextId.current++, confirmed: false,
      match: line.skip ? { status: "none", why: `${line.skip}, so there's nothing to decide.`, options: [], pick: 0, versionKey: "", language: "english" } : null,
    }));
    setNotice(list.dropped ? `Only the first ${IMPORT_MAX_LINES} cards were added. ${plural(list.dropped, "more card")} didn't fit, so import them as a second list.` : "");
    setRows(next); setPriced({}); setText("");
    void matchRows(next.filter((r) => !r.match));
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    setError("");
    if (file.size > MAX_FILE_BYTES) { setError("That file is over 2 MB. Save just the sheet with your cards and try again."); return; }
    try { start(await parseFile(file.name, await file.arrayBuffer())); } catch (err) { setError(err instanceof Error ? err.message : "That file couldn't be read."); }
  }

  const ready = rows.filter((r) => r.confirmed && r.match?.versionKey);
  const toCheck = rows.filter((r) => r.match && r.match.status === "check" && !r.confirmed);
  const missing = rows.filter((r) => r.match?.status === "none");
  const pricedFor = (row: Row) => { const p = priced[keyOf(row)]; return p?.market === market ? p : null; };
  const isDone = (row: Row) => { const p = pricedFor(row); return p !== null && "psa" in p; };
  const unpriced = [...new Map(ready.filter((r) => !isDone(r)).map((r) => [keyOf(r), r])).values()];
  const results = ready.filter(pricedFor);

  async function priceAll() {
    const queue = [...unpriced];
    stop.current = false;
    setBusy({ what: "price", done: 0, total: queue.length }); setError("");
    let limit = "", waiting = 0;
    // One card per request: the day's limit then stops exactly where it should, and
    // cards checked in the last 3 days still come through after it's reached.
    for (const row of queue) {
      if (stop.current) break;
      let result: Priced | null = null;
      try {
        const response = await fetch("/api/batch", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: [{ game: cardOf(row)!.game, versionKey: row.match!.versionKey, language: row.match!.language, market }] }),
        });
        const left = response.headers.get("x-allowance");
        if (left) setAllowance(JSON.parse(left) as Allowance);
        const data = await response.json();
        if (response.status === 429) { limit = data.error; waiting += 1; }
        else if (!response.ok) result = { market, error: data.error ?? "The price search failed." };
        else {
          const one = (data.results as BatchItemResult[])[0];
          result = one.ok
            ? { market, psa: one.result.buckets.filter((b) => b.company === "PSA"), raw: one.result.raw?.check.ok ? one.result.raw.median : one.result.raw?.reference ?? null, at: one.result.fetchedAt }
            : { market, error: one.error };
        }
      } catch {
        result = { market, error: "The price search failed." };
      }
      if (result) { const value = result; setPriced((prev) => ({ ...prev, [keyOf(row)]: value })); }
      setBusy((b) => b && { ...b, done: b.done + 1 });
    }
    setBusy(null);
    if (waiting) setError(`${plural(waiting, "card")} still to price. ${limit} Your list is saved on this device, so come back and carry on.`);
  }

  async function chooseCondition(next: string) {
    setCondition(next);
    if (next !== PSA_ODDS) return;
    const need = [...new Map(results.filter((r) => !(keyOf(r) in psaOdds)).map((r) => [keyOf(r), r])).values()];
    if (!need.length) return;
    setBusy({ what: "odds", done: 0, total: need.length });
    await Promise.all([0, 1, 2].map(async () => {
      for (let row = need.shift(); row; row = need.shift()) {
        const current = row;
        let odds: GradeOdds | null = null;
        try {
          const response = await fetch("/api/population", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ game: cardOf(current)!.game, versionKey: current.match!.versionKey, language: current.match!.language }) });
          if (response.ok) odds = (await response.json()).result?.odds ?? null;
        } catch { /* no record: falls back to Looks clean, and says so */ }
        setPsaOdds((prev) => ({ ...prev, [keyOf(current)]: odds }));
        setBusy((b) => b && { ...b, done: b.done + 1 });
      }
    }));
    setBusy(null);
  }

  const { symbol } = MARKETS[market];
  const money = (n: number) => `${symbol}${Math.round(n).toLocaleString("en-GB")}`;
  const table = results.map((row) => {
    const p = pricedFor(row)!;
    const own = condition === PSA_ODDS ? psaOdds[keyOf(row)] : null;
    const odds = own ?? CONDITIONS[condition] ?? CONDITIONS["Looks clean"];
    const ok = "psa" in p;
    const ready = ok && (market === "us" || usdToGbp || costs.psa != null);
    const verdict: ImportVerdict = ready ? importVerdict(p.psa, p.raw, odds, costs.sellFeePct, costs.psa, market === "uk" ? usdToGbp ?? 1 : 1) : { label: "Not enough data", amount: null };
    return { row, card: cardOf(row)!, version: versionOf(row)!, raw: ok ? p.raw : null, at: ok ? p.at : "", error: ok ? "" : p.error, grades: [7, 8, 9, 10].map((g) => (ok ? p.psa.find((b) => b.grade === g) ?? null : null)), verdict, guessed: condition === PSA_ODDS && !own };
  }).sort((a, b) => (b.verdict.amount ?? -Infinity) - (a.verdict.amount ?? -Infinity));
  const rawTotal = table.reduce((sum, t) => sum + (t.raw ?? 0) * t.row.quantity, 0);
  const dates = table.flatMap((t) => (t.at ? [t.at] : []));
  const worth = table.filter((t) => t.verdict.label === "Grade" || t.verdict.label === "Maybe grade");

  function download() {
    const code = MARKETS[market].currency;
    const head = ["Card", "Number", "Set", "Version", "Quantity", `Ungraded (${code})`, ...[7, 8, 9, 10].flatMap((g) => [`PSA ${g} (${code})`, `PSA ${g} sales`]), "Verdict", `Expected gain from grading (${code})`, "Your price", "Prices from"];
    const body = table.map((t) => [t.card.name, t.card.number, t.card.setName, t.version.label, t.row.quantity, t.raw && Math.round(t.raw * 100) / 100, ...t.grades.flatMap((b) => [b && Math.round(b.median * 100) / 100, b?.count ?? 0]), t.error || t.verdict.label, t.verdict.amount && Math.round(t.verdict.amount), t.row.yourPrice, t.at.slice(0, 10)]);
    const url = URL.createObjectURL(new Blob([`\uFEFF${[head, ...body].map((line) => line.map(csvCell).join(",")).join("\r\n")}`], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = "slabrador-list.csv"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function clear() {
    if (!window.confirm("Clear this list and its prices?")) return;
    stop.current = true;
    setRows([]); setPriced({}); setError(""); setNotice("");
  }

  const order = [...toCheck, ...missing, ...rows.filter((r) => !r.match), ...ready];
  const waitingLines = rows.filter((r) => !r.match);

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:py-8">
      <header className="mb-6 flex items-center gap-2.5">
        <BrandMark size={38} />
        <p className="font-display text-xl font-extrabold tracking-tight max-[359px]:sr-only sm:text-2xl"><Link href="/">Slabrador</Link></p>
        <div className="ml-auto flex shrink-0 items-center gap-3"><Link href="/" className={quiet}>← Single card</Link><UserButton /></div>
      </header>
      <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">Import a list</h1>
      <p className="mt-2 max-w-2xl text-[var(--muted)]">Got a pile of cards? Add them all, check we&apos;ve matched each one, and get every price in one table.</p>

      {error && <p role="alert" className="mt-4 rounded-xl px-4 py-3 text-sm" style={{ background: "var(--bad-soft)", color: "var(--bad)" }}>{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl px-4 py-3 text-sm" style={{ background: "var(--thin-soft)", color: "var(--thin)" }}>{notice}</p>}

      {restored && !rows.length && (
        <section className={`${panel} mt-6`} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void upload(e.dataTransfer.files[0]); }}>
          <label className="block">
            <span className="text-lg font-extrabold">Paste your cards, one per line</span>
            <textarea rows={9} value={text} onChange={(e) => setText(e.target.value)}
              className="mt-2 w-full rounded-2xl border-2 border-[var(--ink)] bg-[var(--surface)] px-4 py-3 text-base"
              placeholder={"Lugia 9/111 Neo Genesis\nCrobat 147/144 reverse holo\nCharizard V SWSH050 x2\nNico Robin OP18-031 manga"} />
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" className={button} disabled={!text.trim()} onClick={() => { setError(""); start(parsePasted(text)); }}>Match my cards</button>
            <label className={`${quiet} cursor-pointer focus-within:outline focus-within:outline-2`}>
              Upload CSV or Excel
              <input type="file" accept=".csv,.tsv,.txt,.xlsx" className="sr-only" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
          </div>
          <p className="mt-3 text-sm text-[var(--muted)]">Include the number printed on the card, and say if it&apos;s reverse holo, 1st Edition, manga and so on. Up to {IMPORT_MAX_LINES} cards. Matching is free and doesn&apos;t use any searches.</p>
        </section>
      )}

      {busy && (
        <section className={`${panel} mt-6 flex items-center gap-4`} role="status">
          <Dog pose="run" className="w-28 shrink-0 sm:w-36" />
          <div className="min-w-0 flex-1">
            <p className="font-extrabold">{busy.what === "match" ? "Matching your cards" : busy.what === "price" ? "Getting prices" : "Getting PSA's record"}: {busy.done} of {busy.total}</p>
            <div className="mt-2 h-3 overflow-hidden rounded-full border-2 border-[var(--ink)]"><div className="h-full bg-[var(--action)] transition-all" style={{ width: `${(100 * busy.done) / Math.max(1, busy.total)}%` }} /></div>
            {busy.what === "price" && <p className="mt-2 text-sm text-[var(--muted)]">Keep this page open. <button type="button" className="underline" onClick={() => { stop.current = true; }}>Stop after this card</button></p>}
          </div>
        </section>
      )}

      {table.length > 0 && (
        <section className={`${panel} mt-6`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold">Your prices</h2>
              <p className="text-sm text-[var(--muted)]">{plural(table.length, "line")} priced. Ungraded total about {money(rawTotal)}. {worth.length} worth grading.{dates.length > 0 && ` Oldest prices: ${priceAge(oldest(dates))}.`}</p>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs"><span className="block text-[var(--muted)]">Condition of these cards</span>
                <select className={field} value={condition} disabled={Boolean(busy)} onChange={(e) => void chooseCondition(e.target.value)}>
                  {[...Object.keys(CONDITIONS), PSA_ODDS].map((name) => <option key={name}>{name}</option>)}
                </select></label>
              <button type="button" className={quiet} onClick={download}>Download CSV</button>
            </div>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[540px] sm:min-w-[680px] text-right text-sm tabular-nums">
              <thead><tr className="border-b-2 border-[var(--ink)] text-xs">
                <th className="py-2 pr-2 text-left">Card</th><th className="px-2">Ungraded</th>{[7, 8, 9, 10].map((g) => <th key={g} className="px-2">PSA {g}</th>)}<th className="hidden pl-2 sm:table-cell">Verdict</th>
              </tr></thead>
              <tbody>
                {table.map((t) => {
                  const verdictText = <>{t.verdict.label}{t.verdict.amount != null && <span className="block text-xs">{t.verdict.amount < 0 ? "−" : "+"}{money(Math.abs(t.verdict.amount))}</span>}{t.guessed && <span className="block text-xs font-normal text-[var(--muted)]">no PSA record, used Looks clean</span>}</>;
                  return (
                  <tr key={t.row.id} className="border-b border-[var(--line)] align-top">
                    <td className="py-2 pr-2 text-left"><span className="block font-bold">{t.card.name}{t.row.quantity > 1 ? ` ×${t.row.quantity}` : ""}</span><span className="block text-xs text-[var(--muted)]">{t.card.number} · {t.card.setName} · {t.version.label}</span>{!t.error && <span className="mt-0.5 block text-sm font-bold sm:hidden" style={{ color: VERDICT_COLOR[t.verdict.label] }}>{verdictText}</span>}</td>
                    {t.error ? <td colSpan={6} className="py-2 text-xs" style={{ color: "var(--bad)" }}>{t.error}</td> : <>
                      <td className="px-2 py-2">{t.raw ? money(t.raw) : "–"}</td>
                      {t.grades.map((b, i) => <td key={i} className="whitespace-nowrap px-2 py-2">{b ? <>{money(b.median)}<span className="block text-xs text-[var(--muted)]">{plural(b.count, "sale")}</span></> : "–"}</td>)}
                      <td className="hidden py-2 pl-2 font-bold sm:table-cell" style={{ color: VERDICT_COLOR[t.verdict.label] }}>{verdictText}</td>
                    </>}
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-[var(--muted)]">Typical sold prices on {MARKETS[market].label}. One or two sales is only a rough guide. The verdict takes off {costs.sellFeePct}% selling fees and {costs.psa != null ? `your PSA cost of ${money(costs.psa)}` : `PSA's US fee${market === "uk" ? " in pounds" : ""}, without postage`}. {condition === PSA_ODDS ? "PSA's record is how every copy it graded turned out. People mostly send in their cleanest, so treat it as the best case." : "Change the condition to match your cards."}</p>
        </section>
      )}

      {rows.length > 0 && (
        <section className={`${panel} mt-6`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold">Check the matches</h2>
              <p className="text-sm text-[var(--muted)]">{ready.length} ready{toCheck.length ? ` · ${toCheck.length} to check` : ""}{missing.length ? ` · ${missing.length} can't be priced` : ""}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {toCheck.length > 1 && <button type="button" className={quiet} disabled={Boolean(busy)} onClick={() => setRows((prev) => prev.map((r) => (r.match?.status === "check" ? { ...r, confirmed: true } : r)))}>All {toCheck.length} look right</button>}
              <button type="button" className={quiet} disabled={Boolean(busy)} onClick={clear}>Clear list</button>
            </div>
          </div>

          {!busy && unpriced.length > 0 && (
            <div className="mt-4 rounded-2xl bg-[var(--bg)] p-4">
              <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-[var(--muted)]">Prices from</span>
                {(["us", "uk"] as const).map((id) => <button key={id} type="button" aria-pressed={market === id} onClick={() => setMarket(id)} className="rounded-full border-2 border-[var(--ink)] px-3 py-1 font-bold" style={market === id ? { background: "var(--sun)", color: "var(--sun-fg)" } : undefined}>{MARKETS[id].label}</button>)}
              </div>
              <button type="button" className={button} onClick={() => void priceAll()}>Price {plural(unpriced.length, "card")}</button>
              <p className="mt-2 text-sm text-[var(--muted)]">
                Counts as {plural(unpriced.length, "check")}. {allowance ? `${leftText(allowance)}.${checksLeft(allowance) < unpriced.length ? ` That covers ${checksLeft(allowance)} of these. Your list is saved on this device, so you can carry on later.` : ""} ${resetText(allowance)}` : unpriced.length > cardsPerDay ? `The site can price ${cardsPerDay} new cards a day for everyone during the beta, so this will take at least ${Math.ceil(unpriced.length / cardsPerDay)} days. Your list is saved on this device.` : `The site can price ${cardsPerDay} new cards a day for everyone during the beta.`}
                {toCheck.length ? ` The ${toCheck.length} still to check won't be priced yet.` : ""}
              </p>
            </div>
          )}

          <ul className="mt-3 divide-y divide-[var(--line)]">
            {order.map((row) => {
              const card = cardOf(row), version = versionOf(row);
              const picture = version?.image ?? card?.image;
              const done = isDone(row);
              return (
                <li key={row.id} className="flex items-start gap-3 py-3">
                  {picture ? <img src={picture} alt="" loading="lazy" className="h-20 w-[3.6rem] shrink-0 rounded object-contain" /> : <span className="h-20 w-[3.6rem] shrink-0 rounded border border-dashed border-[var(--line)]" aria-hidden="true" />}
                  <div className="min-w-0 flex-1">
                    {card ? <>
                      <p className="font-bold leading-tight">{card.name}{row.quantity > 1 ? ` ×${row.quantity}` : ""} <span className="text-sm font-normal text-[var(--muted)]">{card.number} · {card.setName}</span></p>
                      <p className="text-xs text-[var(--muted)]">You wrote: {row.text}{row.yourPrice ? ` (${row.yourPrice})` : ""}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        {row.match!.options.length > 1 && (
                          <select aria-label="Which card" className={field} disabled={Boolean(busy)} value={row.match!.pick}
                            onChange={(e) => { const pick = Number(e.target.value); const next = row.match!.options[pick]; update(row.id, { match: { ...row.match!, pick, versionKey: next.versions[0].key }, confirmed: next.versions.length === 1 }); }}>
                            {row.match!.options.map((o, i) => <option key={o.id} value={i}>{o.name} {o.number} · {o.setName}</option>)}
                          </select>
                        )}
                        {card.versions.length > 1 ? (
                          <select aria-label="Version" className={field} disabled={Boolean(busy)} value={row.match!.versionKey}
                            onChange={(e) => update(row.id, { match: { ...row.match!, versionKey: e.target.value }, confirmed: true })}>
                            {card.versions.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
                          </select>
                        ) : <span className="text-xs font-bold">{version?.label}</span>}
                        {card.game === "onepiece" && <span className="text-xs text-[var(--muted)]">{row.match!.language === "japanese" ? "Japanese" : "English"}</span>}
                      </div>
                    </> : row.match ? (
                      <form onSubmit={(e) => { e.preventDefault(); const next = String(new FormData(e.currentTarget).get("line") ?? "").trim(); if (next.length < 2) return; const again = { ...row, text: next, skip: null, match: null, confirmed: false }; update(row.id, again); void matchRows([again]); }}>
                        <div className="flex flex-wrap gap-2"><input name="line" aria-label="Card" defaultValue={row.text} className={`${field} min-w-0 flex-1`} /><button type="submit" className={quiet} disabled={Boolean(busy)}>Try again</button></div>
                      </form>
                    ) : <p className="text-sm">{row.text}</p>}
                    {!row.confirmed && row.match?.why && <p className="mt-1 text-sm font-bold" style={{ color: row.match.status === "none" ? "var(--bad)" : "var(--thin)" }}>{row.match.why}</p>}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2 text-sm">
                    {row.confirmed ? <span className="font-bold" style={{ color: "var(--good)" }}>{done ? "Priced ✓" : "Ready ✓"}</span>
                      : row.match?.status === "check" ? <button type="button" className={quiet} disabled={Boolean(busy)} onClick={() => update(row.id, { confirmed: true })}>Looks right</button> : null}
                    <button type="button" className="text-xs underline" disabled={Boolean(busy)} aria-label={`Remove ${card?.name ?? row.text}`} onClick={() => setRows((prev) => prev.filter((r) => r.id !== row.id))}>remove</button>
                  </div>
                </li>
              );
            })}
          </ul>

          {!busy && waitingLines.length > 0 && <button type="button" className={`${quiet} mt-3`} onClick={() => void matchRows(waitingLines)}>Match the last {waitingLines.length}</button>}
        </section>
      )}
    </main>
  );
}
