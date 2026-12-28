// How long fetched sales are reused, and how a result says how old its prices
// are. No server imports: the browser uses this too.

/** A card's sales are reused by everyone for this long before we pay to look again. */
export const PRICE_DAYS = 3;
/** A search that found nothing is tried again sooner: it may have been a hiccup. */
export const EMPTY_HOURS = 12;

export function stillFresh(saved: { rows: unknown[]; fetchedAt: string }, now = Date.now()): boolean {
  const hours = saved.rows.length ? PRICE_DAYS * 24 : EMPTY_HOURS;
  return now - Date.parse(saved.fetchedAt) < hours * 3_600_000;
}

/** "today", "yesterday", "2 days ago", then the date, by the reader's own calendar. */
export function priceAge(fetchedAt: string, now = new Date()): string {
  const then = new Date(fetchedAt);
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(then)) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return then.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function oldest(dates: string[]): string {
  return dates.reduce((a, b) => (b < a ? b : a));
}
