# Slabrador

Look up a Pokémon or One Piece card, pick the exact version (1st Edition, Shadowless, Parallel, Manga, reprints…) and language, and get a plain answer: grade it (and with which company) or sell it raw. Behind the answer: what it actually sold for graded on eBay.com over the last 90 days, per company and grade, and the profit after the ungraded value, selling fees and grading cost.

Every listing used, and every listing excluded (with its reason and link), is shown so the numbers can be checked.

## Setup

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY`: accounts (Clerk). Connecting Clerk through the Vercel Marketplace adds both.
   - `ADMIN_EMAILS`: comma-separated emails that can open `/admin` to make beta codes (must be verified in Clerk).
   - `NEXT_PUBLIC_OPERATOR_NAME` / `NEXT_PUBLIC_CONTACT_EMAIL`: your name (or business name) and a contact email, shown on `/terms` and `/privacy` and in the "Report a problem" link. The pages show placeholders until these are set.
   - `COMPSNIPER_API_KEY`: eBay sold-listing searches through CompSniper's own API (preferred).
   - `APIFY_TOKEN` (fallback): the same CompSniper data through its Apify actor, used only when `COMPSNIPER_API_KEY` is not set.
   - `COMPSAPI_KEY` (optional): PSA population for the "Use PSA population" odds (CompsAPI; two requests per card, cached 30 days).
   - `DAILY_LOOKUP_LIMIT` (optional, default 26): new eBay searches allowed per day across the site; each new card uses 2 (graded + ungraded).
   - `BLOB_READ_WRITE_TOKEN` (optional locally; set automatically on Vercel): persistent cache and sales history.
3. `npm run dev`

## Accounts and beta codes

Anyone can create an account (Clerk). With the free tier off, lookups open only after the account redeems a one-time beta code, or for an admin email. An admin can switch the **free tier** on at `/admin` (it starts off): every other account then gets 5 card checks a week, back on Monday at midnight UK time, single cards only, and keeps its last 10 checks. Free accounts share half of the site's daily searches between them, so testers always have the rest (`lib/freeTier.ts`).

**Your checks and favourites** (`lib/history.ts`): each account keeps its last 50 checks (free accounts see 10). Testers and paid accounts can star up to 50 as favourites, which never drop off.

**Plans and packs** (`lib/plans.ts` for the numbers, `lib/account.ts` for the counting): Pro is 150 checks a month, Grader 500, and a pack is 50 checks for 12 months. Checks come from the monthly plan first, then this week's free ones (accounts without a plan), then the pack that runs out soonest. A failed search gives them back. These accounts get the binder check and list import, and their searches aren't held to `DAILY_LOOKUP_LIMIT`, though they count towards it. There are no payments yet: an admin gives plans and packs by hand at `/admin`.

 Admins make codes, see who used them and switch them off at `/admin`; switching a code off takes away that account's full access. Codes and members are stored in the JSON store (`beta/`).

## What it does

- **A decision first.** "Grade it with PSA", "Sell it raw", or "Probably…" when sales are thin, with the raw-vs-graded comparison and best / likely / worst case underneath.
- **Ungraded value from eBay.** Each card also gets a raw (ungraded) sold search on the same eBay site; the median of near-mint single copies becomes the ungraded value when it agrees with TCGplayer (0.4×–2.5×) and sits below a 10's price. Counterfeits, merchandise, played copies and reprints are filtered out with reasons.
- **PSA population.** "Use PSA population" fills the odds from PSA's grade counts for exactly this version (English/Japanese, alt art, 1st Edition…), with the caveat that only chosen copies get submitted.
- **Condition → odds.** Pick a condition (or type odds) for one expected-profit number per company. Grades with no sales use another company's price or the ungraded value, and say so.
- **Binder mode.** Up to 10 cards, each with its own condition and ungraded value, sorted into grade / sell raw / not enough data with totals.
- **Repeat slabs counted once.** Cert numbers are read from titles; the same slab sold twice is one data point.
- **Grading fees and waits** from `lib/tcgGrading/gradingFees.ts`, each with its source and check date (PSA from PSA's own announcements; CGC/BGS as reported ranges, never pre-filled).
- **Every lookup is saved** (Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set, otherwise memory): results are served from the store for 3 days, and every listing ever seen is kept in `history/` so a price history builds up beyond eBay's 90-day window.

## Cost

With `COMPSNIPER_API_KEY`: one request per card looked up, whatever the number of listings (up to 240, with the real accepted Best Offer price where CompSniper finds it). The free plan includes 100 requests a month; paid plans start at $9 for 2,000 (about $0.005 per lookup). Repeat lookups of the same card within 3 days are served from the store and cost nothing.

Apify fallback: one capped run, up to 80 listings at $0.002 each (at most $0.16), refused when the Apify account is nearly out of monthly credit.

## Checks

`npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`.

To look at the results UI without spending data requests, `node --experimental-strip-types scripts/dev-fixture.mts > fixture.json` builds a realistic `/api/sales` response from real titles; serve it to the page with a browser route mock.

## Data sources

- Cards and raw prices: api.tcgdex.net for Pokémon (replaced api.pokemontcg.io, which shuts down on 1 Mar 2027), optcgapi.com for One Piece (both TCGplayer market prices)
- One Piece pictures where optcgapi serves one file for several versions: TCGplayer's product list via tcgcsv.com (cached a day)
- PSA population: CompsAPI (`api.compsapi.com/v1/lookup` + `/v1/population`); their terms allow showing the data and derived figures inside your own product, but not redistributing raw listings in bulk
- Graded sold listings: eBay.com via CompSniper (`api.compsniper.com/v1/scrape`), or its Apify actor `compsniper/compsniper-ebay-sold-listings` as a fallback
