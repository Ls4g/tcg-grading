// Grading-check rules, tested against real eBay sold-listing titles.
//
//   node --experimental-strip-types scripts/test-tcg-grading.mjs
//
// Titles below were returned by the live Apify eBay sold search on 9 Nov 2026
// for "Shanks OP01-120" and "Charizard 4/102". They are the point of the test:
// the same card number covers base, parallel, manga, Premium Booster reprint,
// Japanese, Chinese, signed and serialized copies, and Celebrations reprints,
// all at very different prices.
import assert from "node:assert/strict";
import { bucketByGrade, judgeListing, parseGrade } from "../lib/tcgGrading/listings.ts";
import { adviseOn } from "../lib/tcgGrading/advice.ts";

const row = (title, soldPrice, extra = {}) => ({ title, soldPrice, soldCurrency: "USD", url: "https://www.ebay.com/itm/1", endedAt: "2026-11-01T00:00:00Z", ...extra });

// ---- Grade parsing ----
const grades = {
  "One Piece Shanks OP01-120 Romance Dawn ENG PSA10! /143*": "PSA 10",
  "Shanks (120) Alternate Art OP01-120 Romance Dawn Foil PSA9": "PSA 9",
  "2024 ONE PIECE SHANKS SECRET RARE OP01-120 CGC 10 PRISTINE TL3": "CGC 10 Pristine",
  "Graded Shanks OP01-120 The Best SEC Alt Art 10 CGC One Piece": "CGC 10",
  "One Piece GRADED Shanks PRB01 OP01-120 SEC Alt Art The Best GM 10 CGC": "CGC 10",
  "Pokemon 1999 Charizard 4/102 Holo Base Set Shadowless BGS 7.5": "BGS 7.5",
  "Pokemon TCG Charizard 4/102 Base Set Unlimited Holo 1999 BGS 9 Mint": "BGS 9",
  "1999 Charizard 4/102 Holo PSA 4": "PSA 4",
  "Charizard 4/102 BGS 10 Black Label": "BGS 10 Black Label",
};
for (const [title, label] of Object.entries(grades)) assert.equal(parseGrade(title)?.label, label, title);
assert.equal(parseGrade("Charizard 4/102 PSA 9 crossover from CGC 9.5"), null, "two companies is ambiguous");
assert.equal(parseGrade("Charizard 4/102 Base Set Holo"), null);

// ---- One Piece versions ----
const op = [
  row("One Piece Shanks OP01-120 Romance Dawn ENG PSA10! /143*", 144.85),
  row("One Piece CCG Shanks OP01-120 Alternate Art Secret Rare Foil PSA 9 2022", 125),
  row("Shanks (Parallel) OP01-120 Romance Dawn Foil PSA 9", 50),
  row("2022 One Piece OP01 #120 Shanks Manga Alt Art PSA 10 Gem Mint English", 4500),
  row("SHANKS MANGA ALTERNATE ART ONE PIECE JAPANESE OP01-120 ROMANCE DAWN 2022 PSA 10", 1404.02),
  row("PSA 10 Shanks (Manga Alt Art) OP01-120 SEC ROMANCE DAWN ONE PIECE Chinese 2022", 365),
  row("One Piece Graded: Shanks OP01-120 Serialized Top Prize PSA 10", 3449.99),
  row("Brandon Potter Signed 2022 One Piece #OP01-120 Shanks Manga Art CGC 10 AUTO 10", 2700),
  row("Bandai Shanks OP01-120 Premium Booster The Best Alt Art Secret Rare Foil PSA 10", 205.5),
  row("Shanks OP01-120 Alternate Art Parallel One Piece CGC 10 Gem Mint", 80),
  row("PSA 8 Shanks OP01-120 Comic Parallel One Piece Card Game Japanese", 809.61),
  row("Shanks OP01-120 Alt Art PSA 10", 300, { isBestOfferAccepted: true }),
  row("Shanks OP01-120 Alt Art PSA 10", 300, { soldCurrency: "GBP" }),
  row("Shanks OP01-120 Alt Art PSA 10", 300, { url: null }),
];
const shanks = (variantTags, language = "english") => ({ game: "onepiece", name: "Shanks", number: "OP01-120", variantTags, language });
const usedTitles = (target, rows) => rows.map((r) => judgeListing(target, r)).filter((v) => v.used).map((v) => v.title);

assert.deepEqual(usedTitles(shanks([]), op), ["One Piece Shanks OP01-120 Romance Dawn ENG PSA10! /143*"]);
assert.deepEqual(usedTitles(shanks(["alt-art"]), op), [
  "One Piece CCG Shanks OP01-120 Alternate Art Secret Rare Foil PSA 9 2022",
  "Shanks (Parallel) OP01-120 Romance Dawn Foil PSA 9",
  "Shanks OP01-120 Alternate Art Parallel One Piece CGC 10 Gem Mint",
]);
assert.deepEqual(usedTitles(shanks(["manga"]), op), ["2022 One Piece OP01 #120 Shanks Manga Alt Art PSA 10 Gem Mint English"]);
assert.deepEqual(usedTitles(shanks(["manga"], "japanese"), op), [
  "SHANKS MANGA ALTERNATE ART ONE PIECE JAPANESE OP01-120 ROMANCE DAWN 2022 PSA 10",
  "PSA 8 Shanks OP01-120 Comic Parallel One Piece Card Game Japanese",
]);
assert.deepEqual(usedTitles(shanks(["prb", "alt-art"]), op), ["Bandai Shanks OP01-120 Premium Booster The Best Alt Art Secret Rare Foil PSA 10"]);

const reasons = op.map((r) => judgeListing(shanks(["alt-art"]), r).reason);
assert.match(reasons[6], /serialized/);
assert.match(reasons[7], /signed/);
assert.match(reasons[11], /best offer/);
assert.match(reasons[12], /GBP/);
assert.match(reasons[13], /link/);

// ---- Pokémon prints ----
const pk = [
  row("1999 Charizard 4/102 Holo PSA 4", 345),
  row("Pokémon TCG Charizard 1999 Base Set 4/102 Holo Rare PSA 5 Graded EN", 507.38),
  row("Pokemon Celebrations Charizard 4/102 Classic Collection Holo Card CGC 9 Mint", 135),
  row("Pokémon 30th Anniversary Celebration Charizard 4/102 NM PSA10 contender pregrade", 185),
  row("Pokemon 1999 Charizard 4/102 Holo Base Set Shadowless PSA 4", 1016.01),
  row("Pokemon TCG Charizard 4/102 Base Set Unlimited Holo 1999 BGS 9 Mint", 1200),
  row("Charizard 4/102 Base Set 1st Edition Holo PSA 7", 9000),
  row("1999 Pokemon Base Set 1st Edition Shadowless Charizard 4/102 PSA 6", 8000),
  row("Charizard 4/130 Base Set 2 Holo PSA 9", 400),
  row("Japanese Charizard No. 006 Base Set Holo PSA 8", 600),
];
const zard = (variantTags) => ({ game: "pokemon", name: "Charizard", number: "4", printedTotal: 102, variantTags, language: "english" });
assert.deepEqual(usedTitles(zard([]), pk), [
  "1999 Charizard 4/102 Holo PSA 4",
  "Pokémon TCG Charizard 1999 Base Set 4/102 Holo Rare PSA 5 Graded EN",
  "Pokemon TCG Charizard 4/102 Base Set Unlimited Holo 1999 BGS 9 Mint",
]);
assert.deepEqual(usedTitles(zard(["shadowless"]), pk), ["Pokemon 1999 Charizard 4/102 Holo Base Set Shadowless PSA 4"]);
assert.deepEqual(usedTitles(zard(["1st-edition"]), pk), [
  "Charizard 4/102 Base Set 1st Edition Holo PSA 7",
  "1999 Pokemon Base Set 1st Edition Shadowless Charizard 4/102 PSA 6",
]);
assert.deepEqual(usedTitles(zard(["reprint"]), pk), ["Pokemon Celebrations Charizard 4/102 Classic Collection Holo Card CGC 9 Mint"]);

// ---- Buckets + advice ----
const verdicts = [
  ...[100, 120, 110].map((p) => judgeListing(zard([]), row(`Charizard 4/102 PSA 10`, p))),
  ...[40, 45, 50].map((p) => judgeListing(zard([]), row(`Charizard 4/102 PSA 9`, p))),
  ...[120, 130, 125].map((p) => judgeListing(zard([]), row(`Charizard 4/102 CGC 9`, p))),
  judgeListing(zard([]), row(`Charizard 4/102 CGC 10 Pristine`, 300)),
];
const buckets = bucketByGrade(verdicts);
assert.deepEqual(buckets.map((b) => [b.label, b.count, b.median]), [
  ["CGC 10 Pristine", 1, 300], ["PSA 10", 3, 110], ["CGC 9", 3, 125], ["PSA 9", 3, 45],
]);

const advice = adviseOn(buckets, { rawCost: 30, sellFeePct: 10, gradingCost: { PSA: 25, CGC: 20 } });
assert.match(advice.sameGrade.join("\n"), /Grade 9: CGC \$125 · PSA \$45\.00\. CGC pays most — about 2\.8× more than PSA/);
assert.deepEqual(advice.crossGrade, ["CGC 9 ($125) sells for more than PSA 10 ($110)."]);
// PSA 9: 45*0.9-30-25 = -14.5 -> loses; PSA 10: 99-55 = 44 -> profit.
const psa9 = advice.outcomes.find((o) => o.label === "PSA 9");
assert.equal(psa9.net, -14.5);
assert.match(advice.breakEven.join("\n"), /PSA: makes money at PSA 10 or better/);
assert.match(advice.breakEven.join("\n"), /CGC: makes money at CGC 9 or better/);
assert.match(advice.verdict, /Worth grading if it gets 9 or better/);

const losing = adviseOn(buckets, { rawCost: 500, sellFeePct: 13, gradingCost: { PSA: 25, CGC: 20 } });
assert.match(losing.verdict, /^Not worth grading/);
assert.match(adviseOn([], { rawCost: 1, sellFeePct: 13, gradingCost: {} }).verdict, /No graded sales/);

console.log("TCG grading check: grade parsing, version matching and advice all pass.");

// ---- Cert numbers, repeat slabs, 30-day trend, expected profit ----
import { dropRepeatSlabs, parseCert } from "../lib/tcgGrading/listings.ts";
import { expectedFor, outcomesFor, oddsAreUsable } from "../lib/tcgGrading/advice.ts";
import { suggestPsaTier } from "../lib/tcgGrading/gradingFees.ts";

assert.equal(parseCert("Charizard 4/102 Base Set Holo PSA 9 cert 12345678"), "12345678");
assert.equal(parseCert("Charizard 4/102 PSA 10 #87654321 1999"), "87654321");
assert.equal(parseCert("Shanks OP01-120 CGC 10 4195432-001"), "4195432001");
assert.equal(parseCert("Shanks OP01-120 PSA 10 1999 Romance Dawn SWSH050"), null, "years and card codes are not certs");

const repeat = dropRepeatSlabs([
  judgeListing(zard([]), row("Charizard 4/102 PSA 9 cert 12345678", 500, { endedAt: "2026-09-01T00:00:00Z" })),
  judgeListing(zard([]), row("Charizard 4/102 PSA 9 cert 12345678", 560, { endedAt: "2026-10-15T00:00:00Z" })),
  judgeListing(zard([]), row("Charizard 4/102 PSA 9 cert 99999999", 520, { endedAt: "2026-10-01T00:00:00Z" })),
]);
assert.deepEqual(repeat.map((v) => v.used), [false, true, true]);
assert.match(repeat[0].reason, /same slab \(cert 12345678\)/);

const now = Date.parse("2026-11-16T00:00:00Z");
const trend = bucketByGrade([
  judgeListing(zard([]), row("Charizard 4/102 PSA 9", 100, { endedAt: "2026-08-25T00:00:00Z" })),
  judgeListing(zard([]), row("Charizard 4/102 PSA 9", 100, { endedAt: "2026-09-20T00:00:00Z" })),
  judgeListing(zard([]), row("Charizard 4/102 PSA 9", 80, { endedAt: "2026-11-01T00:00:00Z" })),
  judgeListing(zard([]), row("Charizard 4/102 PSA 9", 70, { endedAt: "2026-11-10T00:00:00Z" })),
], now);
assert.equal(trend[0].median, 90);
assert.equal(trend[0].recentCount, 2);
assert.equal(trend[0].recentMedian, 75);

assert.equal(oddsAreUsable({ 10: 60, 9: 30, 8: 10, 7: 0 }), true);
assert.equal(oddsAreUsable({ 10: 60, 9: 30, 8: 20, 7: 0 }), false);
const oddsCosts = { rawCost: 30, sellFeePct: 10, gradingCost: { PSA: 25, CGC: 20 }, gradeOdds: { 10: 50, 9: 40, 8: 10, 7: 0 } };
const expected = expectedFor(outcomesFor(buckets, oddsCosts), oddsCosts);
// PSA 10 net 44, PSA 9 net -14.5, PSA 8: no sales anywhere, so it sells at raw
// value: 30*0.9-30-25 = -28. 0.5*44 + 0.4*-14.5 + 0.1*-28 = 13.4.
const psa = expected.find((e) => e.company === "PSA");
assert.equal(psa.expectedNet, 13.4);
assert.equal(psa.coveredPct, 90);
assert.deepEqual(psa.missingGrades, [8]);
assert.equal(psa.used.find((u) => u.grade === 8).source, "raw value");
// CGC: no plain CGC 10 (only Pristine), so PSA 10 stands in: 69-20 = 49;
// CGC 9: 62.5; 8 at raw value: -23. 0.5*49 + 0.4*62.5 + 0.1*-23 = 47.2.
const cgc = expected.find((e) => e.company === "CGC");
assert.equal(cgc.expectedNet, 47.2);
assert.equal(cgc.coveredPct, 40);
assert.equal(cgc.used.find((u) => u.grade === 10).source, "other company");
// CGC looks better but only 40% is its own data: the verdict stays on PSA and says why.
const oddsAdvice = adviseOn(buckets, oddsCosts);
assert.match(oddsAdvice.verdict, /Worth grading at your odds: expected profit \$13\.40 per card with PSA/);
assert.match(oddsAdvice.warnings.join("\n"), /CGC shows a higher expected profit \(\$47\.20\)/);

// Thin data must not drive the verdict (live Umbreon VMAX 215/203, 17 Nov 2026:
// one BGS 10 at $6,100 made BGS look best while PSA had 22 PSA 10 sales).
const thinCase = bucketByGrade([
  judgeListing(zard([]), row("Charizard 4/102 BGS 10 Pristine", 6100)),
  ...[3400, 3500, 3600].map((p) => judgeListing(zard([]), row("Charizard 4/102 PSA 10", p))),
  ...[1850, 1900, 2000].map((p) => judgeListing(zard([]), row("Charizard 4/102 PSA 9", p))),
  ...[1200, 1900, 1950].map((p) => judgeListing(zard([]), row("Charizard 4/102 PSA 8", p))),
  ...[1500, 1600, 1800].map((p) => judgeListing(zard([]), row("Charizard 4/102 PSA 6", p))),
]);
const thinAdvice = adviseOn(thinCase, { rawCost: 2265, sellFeePct: 13, gradingCost: { PSA: 75, BGS: 75 }, gradeOdds: { 10: 30, 9: 45, 8: 20, 7: 5 } });
assert.match(thinAdvice.verdict, /with PSA/);
assert.match(thinAdvice.warnings.join("\n"), /BGS shows a higher expected profit/);

assert.equal(suggestPsaTier(110)?.name, "Value");
assert.equal(suggestPsaTier(110)?.feeUsd, 39.99);
assert.equal(suggestPsaTier(800)?.name, "Standard");
assert.equal(suggestPsaTier(1200)?.name, "Priority");
// Above $1,500 the higher tiers' caps couldn't be confirmed: no guess.
assert.equal(suggestPsaTier(5326), null);
import { waitText } from "../lib/tcgGrading/gradingFees.ts";
assert.equal(waitText("PSA", 800), "70–80 business days at PSA Standard");
assert.equal(waitText("PSA", 9000), null);
assert.match(waitText("CGC", 100), /working days at CGC's cheapest tiers/);
assert.equal(waitText("TAG", 100), null);

// ---- Typed "other version" ----
import { customVersion, customVersionWords } from "../lib/tcgGrading/cards.ts";
assert.deepEqual(customVersionWords("Magazine Promo"), ["magazine", "promo"]);
const typed = customVersion("ST21-014", "Magazine Promo", "onepiece");
assert.equal(typed.key, "ST21-014|custom:Magazine Promo");
const luffy = { game: "onepiece", name: "Monkey.D.Luffy", number: "ST21-014", variantTags: typed.variantTags, language: "japanese", mustMention: typed.mustMention };
assert.deepEqual(typed.variantTags, ["promo"]);
const luffyRows = [
  row("One Piece Monkey D Luffy ST21-014 Magazine Promo Japanese PSA 10", 400),
  row("One Piece Monkey D Luffy ST21-014 Japanese PSA 10", 60),
  row("Monkey D Luffy ST21-014 Promo Japan PSA 9", 50),
];
assert.deepEqual(usedTitles(luffy, luffyRows), ["One Piece Monkey D Luffy ST21-014 Magazine Promo Japanese PSA 10"]);
assert.match(judgeListing(luffy, luffyRows[1]).reason, /doesn't mention "magazine", "promo"/);
assert.equal(customVersion("ST21-014", "  ", "onepiece"), null);

// ---- eBay search terms per version ----
import { soldSearchKeyword } from "../lib/tcgGrading/cards.ts";
const opCard = { game: "onepiece", id: "ST21-014", name: "Monkey.D.Luffy", number: "ST21-014", setName: "Starter Deck EX: Gear 5", rarity: "SR", image: null, versions: [] };
const base = { key: "ST21-014|ST21-014", label: "Base", rawMarketUsd: 10.5, variantTags: [] };
const parallel = { key: "ST21-014|ST21-014_p1", label: "Parallel", rawMarketUsd: 30.41, variantTags: ["alt-art"] };
const promo = { key: "ST21-014|promo:ST21-014", label: "3rd Anniversary Treasure Campaign Pack (Promo)", rawMarketUsd: 1720.22, variantTags: ["foil-variant"] };
assert.equal(soldSearchKeyword({ card: opCard, version: base }), "Monkey.D.Luffy ST21-014 (PSA,CGC,BGS)");
assert.equal(soldSearchKeyword({ card: opCard, version: parallel }), 'Monkey.D.Luffy ST21-014 (parallel,"alt art","alternate art") (PSA,CGC,BGS)');
assert.equal(soldSearchKeyword({ card: opCard, version: promo }), "Monkey.D.Luffy ST21-014 (3rd,anniversary,treasure) (PSA,CGC,BGS)");
assert.equal(soldSearchKeyword({ card: opCard, version: typed }, "japanese"), "Monkey.D.Luffy ST21-014 magazine promo japanese (PSA,CGC,BGS)");
const pkCard = { ...opCard, game: "pokemon", id: "base1-4", name: "Charizard", number: "4/102" };
assert.equal(soldSearchKeyword({ card: pkCard, version: { key: "base1-4|1stEditionHolofoil", label: "1st Edition Holofoil", rawMarketUsd: null, variantTags: ["1st-edition"] } }),
  'Charizard 4/102 ("1st edition","first edition") (PSA,CGC,BGS)');

// ---- Live run 17 Nov 2026: titles that were wrongly counted ----
// Umbreon VMAX 215/203: German copies ("GER") counted as English.
const umbreon = { game: "pokemon", name: "Umbreon VMAX", number: "215", printedTotal: 203, variantTags: [], language: "english" };
assert.equal(judgeListing(umbreon, row("UMBREON VMAX POKEMON EVOLVING SKIES FA SECRET RARE GER 215/203 2021 PSA 8", 1215.17)).reason, "different language");
assert.equal(judgeListing(umbreon, row("Pokemon 2021 Umbreon VMAX 215/203 Alt Art Evolving Skies GEM MINT PSA 10", 3400)).used, true);

// OP05-119 Luffy, base version: SP, alt art, promo-set and OP09 reprints counted as base.
const gear5 = { game: "onepiece", name: "Monkey.D.Luffy", number: "OP05-119", variantTags: [], language: "english" };
const wrongForBase = {
  "2025 One Piece Monkey D. Luffy Special Card Alternative Art #OP05-119 PSA 10": /different version/,
  "2025 One Piece Monkey D. Luffy Special Card #OP05-119 PSA 9": /different version \(listing is sp\)/,
  "One Piece 2025 Promo Monkey.D.Luffy SEC OP05-119 EN 2nd Anniversary Set BGS 9.5": /different version \(listing is promo\)/,
  "MONKEY D. LUFFY 2025 ONE PIECE 2ND ANNIVERSARY SET OP05-119 SEC PSA 9 Q2029": /different version \(listing is promo\)/,
  "Psa Monkey.D.Luffy OP05-119 OP09-EMPERORS IN THE New WORLD [PSA 10]": /listing names set OP09/,
};
for (const [title, reason] of Object.entries(wrongForBase)) assert.match(judgeListing(gear5, row(title, 100)).reason, reason, title);
const rightForBase = [
  "Monkey D. Luffy OP05-119 SEC Gear5 One Piece OP-05 En PSA 10 💎",
  "PSA10 Monkey D. Luffy OP05-119 SEC Foil English 2023 One Piece TCG OG PRINT",
  "2023 One Piece OP05-119 Monkey D. Luffy PSA 10 Gem Mint #119 Awakening New Era",
  "One Piece 2023 Awakening New Era Monkey D. Luffy OP05-119 EN Foil PSA 9",
];
for (const title of rightForBase) assert.equal(judgeListing(gear5, row(title, 80)).used, true, title);
// The promo version itself still accepts listings that never say "promo".
const promoVersion = { ...gear5, variantTags: ["promo"] };
assert.equal(judgeListing(promoVersion, row("One Piece 2025 Promo Monkey.D.Luffy SEC OP05-119 EN 2nd Anniversary Set BGS 9.5", 27.56)).used, true);
// A Wanted Poster version is an OP09 reprint, so OP09 in its titles is fine.
const wanted = { ...gear5, variantTags: ["wanted"] };
assert.equal(judgeListing(wanted, row("2024 One Piece EN OP09 Monkey D. Luffy Wanted Poster OP05-119 PSA 10", 960)).used, true);

// ---- CompSniper rows (shapes from the live run, 17 Nov 2026) ----
import { toSoldRow, GRADING_MAX_CHARGE_USD, GRADING_RESULTS } from "../lib/tcgGrading/soldSearch.ts";
import { dropPriceOutliers } from "../lib/tcgGrading/listings.ts";
assert.equal(GRADING_RESULTS, 80);
assert.equal(GRADING_MAX_CHARGE_USD, 0.18);
const csBase = { itemId: "1", title: "Umbreon VMAX PSA 8 Evolving Skies 215/203 Holo Secret Rare Alt Art", url: "https://www.ebay.com/itm/1", endedAt: "2026-11-12", soldCurrency: "USD", thumbnailUrl: "https://i.ebayimg.com/images/g/x/s-l500.jpg" };
// Accepted offer with a found price: that price is used, not the asking price.
const paidRow = toSoldRow({ ...csBase, soldPrice: "1895.00", bestOfferAccepted: true, acceptedOfferPrice: "1825.00", acceptedOfferPriceStatus: "found" });
const paidVerdict = judgeListing(umbreon, paidRow);
assert.equal(paidVerdict.used, true);
assert.equal(paidVerdict.price, 1825);
assert.equal(paidVerdict.bestOffer, true);
assert.equal(paidVerdict.imageUrl, csBase.thumbnailUrl);
// Accepted offer, price not found or still pending: excluded with the reason.
for (const status of ["not_available", "pending"]) {
  const hidden = judgeListing(umbreon, toSoldRow({ ...csBase, soldPrice: "1649.99", bestOfferAccepted: true, acceptedOfferPrice: null, acceptedOfferPriceStatus: status }));
  assert.match(hidden.reason, /best offer accepted; the real price paid is hidden/);
}
// Plain sale.
assert.equal(judgeListing(umbreon, toSoldRow({ ...csBase, soldPrice: "1840.00", bestOfferAccepted: null })).price, 1840);

// Outliers: the real OP05-119 base PSA 10 set from CompSniper. $381.60 has no
// version word in its title but is ~6× the rest (an unlabelled alt art).
const baseTens = [85, 89.27, 53, 60, 59, 36.68, 61, 381.6, 125.27].map((p, i) =>
  judgeListing(gear5, row(`One Piece 2023 Monkey D. Luffy OP05-119 Awakening of the New Era PSA 10 #${i}`, p)));
const cleaned = dropPriceOutliers(baseTens);
assert.deepEqual(cleaned.filter((v) => !v.used).map((v) => v.price), [381.6]);
assert.match(cleaned.find((v) => v.price === 381.6).reason, /over 3× the other PSA 10 sales/);
// Under 4 sales in a grade: nothing is judged an outlier.
assert.equal(dropPriceOutliers(baseTens.slice(5, 8)).every((v) => v.used), true);
// Low outliers too.
assert.match(dropPriceOutliers([...baseTens.slice(0, 5), judgeListing(gear5, row("One Piece Monkey D. Luffy OP05-119 PSA 10 low", 9))]).find((v) => v.price === 9).reason, /under a third/);

// ---- Headline (the big number the result leads with) ----
assert.deepEqual(oddsAdvice.headline, { tone: "good", action: "Grade it with PSA", company: "PSA", amount: 13.4, label: "expected profit with PSA" });
// This one loses money, so the label says loss rather than "profit" with a minus sign.
assert.ok(thinAdvice.headline.amount < 0);
assert.equal(thinAdvice.headline.label, "expected loss with PSA");
assert.equal(losing.headline.tone, "bad");
assert.equal(losing.headline.action, "Sell it raw");
assert.ok(losing.headline.amount < 0);
assert.deepEqual(adviseOn([], { rawCost: 1, sellFeePct: 13, gradingCost: {} }).headline, { tone: "thin", action: "Not enough sales to tell", company: null, amount: null, label: "No graded sales found" });
assert.equal(thinAdvice.headline.action, "Sell it raw");
const noOdds = adviseOn(buckets, { rawCost: 30, sellFeePct: 10, gradingCost: { PSA: 25, CGC: 20 } });
// Best plain result is the 1-sale CGC 10 Pristine: shown, but flagged as thin.
assert.equal(noOdds.headline.tone, "thin");
assert.match(noOdds.headline.label, /^if it gets CGC 10 Pristine/);

// ---- Scenarios: best / likely / worst for one company ----
import { scenariosFor } from "../lib/tcgGrading/advice.ts";
// Odds 50/40/10/0: likely = 10 (highest chance), worst = 8 (lowest with any chance).
const psaScenarios = scenariosFor(outcomesFor(buckets, oddsCosts), oddsCosts, "PSA");
assert.deepEqual(psaScenarios.map((x) => [x.kind, x.grade, x.net, x.source, x.salePrice]), [
  ["best", 10, 44, "sales", 110], ["likely", 10, 44, "sales", 110], ["worst", 8, -28, "raw value", 30],
]);
// No odds: best 10, likely 9, worst 8.
const plainCosts = { rawCost: 30, sellFeePct: 10, gradingCost: { PSA: 25 } };
assert.deepEqual(scenariosFor(outcomesFor(buckets, plainCosts), plainCosts, "PSA").map((x) => [x.kind, x.grade, x.net]), [["best", 10, 44], ["likely", 9, -14.5], ["worst", 8, -28]]);
// A company with no sales at a grade borrows it from another company.
assert.equal(scenariosFor(outcomesFor(buckets, plainCosts), plainCosts, "CGC")[0].source, "other company");

// ---- Pokémon via TCGdex (shapes from the live API, 25 Nov 2026) ----
import { parsePokemonSearch, tcgdexToPokemonCard } from "../lib/tcgGrading/cards.ts";
assert.deepEqual(parsePokemonSearch("dragonite 52/108"), { name: "dragonite", number: "52", printedTotal: 108 });
assert.deepEqual(parsePokemonSearch("4/102"), { name: "", number: "4", printedTotal: 102 });
assert.deepEqual(parsePokemonSearch("charizard ex 6"), { name: "charizard ex", number: "6", printedTotal: null });
assert.deepEqual(parsePokemonSearch("Umbreon VMAX"), { name: "Umbreon VMAX", number: null, printedTotal: null });

const dragonite = tcgdexToPokemonCard({
  id: "xy6-52", localId: "52", name: "Dragonite", image: "https://assets.tcgdex.net/en/xy/xy6/52", rarity: "Rare Holo",
  set: { id: "xy6", name: "Roaring Skies", cardCount: { official: 108, total: 112 } },
  variants: { firstEdition: false, holo: false, normal: true, reverse: false },
  pricing: { tcgplayer: { unit: "USD", updated: "2026-11-24T22:16:28Z", holofoil: { marketPrice: 29.7, midPrice: 31 }, "reverse-holofoil": { marketPrice: 30.66, midPrice: 32 } } },
});
assert.equal(dragonite.number, "52");
assert.equal(dragonite.set.printedTotal, 108);
assert.equal(dragonite.images.small, "https://assets.tcgdex.net/en/xy/xy6/52/low.webp");
assert.deepEqual(dragonite.tcgplayer.prices, { holofoil: { market: 29.7, mid: 31 }, reverseHolofoil: { market: 30.66, mid: 32 } });

// Neo Genesis Lugia: 1st Edition priced separately, zero-padded sv numbers shown plainly.
const lugia = tcgdexToPokemonCard({
  id: "neo1-9", localId: "9", name: "Lugia", set: { id: "neo1", name: "Neo Genesis", cardCount: { official: 111 } },
  variants: { firstEdition: true, holo: true }, pricing: { tcgplayer: { "1st-edition-holofoil": { marketPrice: 1300 }, "unlimited-holofoil": { marketPrice: 513.49 } } },
});
assert.deepEqual(Object.keys(lugia.tcgplayer.prices), ["1stEditionHolofoil", "unlimitedHolofoil"]);
assert.equal(tcgdexToPokemonCard({ id: "sv03.5-006", localId: "006", name: "Charizard ex", set: { id: "sv03.5", name: "151", cardCount: { official: 165 } } }).number, "6");
// A 0 price from the source means unknown, not free.
assert.equal(tcgdexToPokemonCard({ id: "x-1", localId: "1", name: "X", set: { id: "x", name: "X" }, pricing: { tcgplayer: { normal: { marketPrice: 0, midPrice: 0 } } } }).tcgplayer.prices.normal.market, null);

// ---- Sold-listing source: CompSniper direct first, Apify as fallback ----
import { compsniperUrl, soldSourceFromEnv } from "../lib/tcgGrading/soldSearch.ts";
assert.deepEqual(soldSourceFromEnv({ COMPSNIPER_API_KEY: "cs_live_x", APIFY_TOKEN: "apify_x" }), { kind: "compsniper", key: "cs_live_x" });
assert.deepEqual(soldSourceFromEnv({ APIFY_TOKEN: "apify_x" }), { kind: "apify", token: "apify_x" });
assert.deepEqual(soldSourceFromEnv({ COMPSNIPER_API_KEY: "  ", APIFY_TOKEN: "apify_x" }), { kind: "apify", token: "apify_x" });
assert.equal(soldSourceFromEnv({}), null);
const csUrl = new URL(compsniperUrl("Umbreon VMAX 215/203 (PSA,CGC,BGS)"));
assert.equal(csUrl.origin + csUrl.pathname, "https://api.compsniper.com/v1/scrape");
assert.deepEqual(Object.fromEntries(csUrl.searchParams), {
  keyword: "Umbreon VMAX 215/203 (PSA,CGC,BGS)", ebaySite: "ebay.com", itemCondition: "any", sold: "true",
  count: "240", relevance: "false", bestOfferPrice: "true",
});

// ---- UK market: eBay.co.uk in GBP, its own cache, never mixed with USD ----
import { MARKETS, marketFrom, storeKeyFor } from "../lib/tcgGrading/market.ts";
assert.equal(marketFrom("uk").site, "ebay.co.uk");
assert.equal(marketFrom("anything else").id, "us");
assert.equal(storeKeyFor("Umbreon VMAX 215/203 (PSA,CGC,BGS)", MARKETS.us), "Umbreon VMAX 215/203 (PSA,CGC,BGS)", "US keys unchanged, so saved history is kept");
assert.equal(storeKeyFor("Umbreon VMAX 215/203 (PSA,CGC,BGS)", MARKETS.uk), "uk|Umbreon VMAX 215/203 (PSA,CGC,BGS)");
assert.equal(new URL(compsniperUrl("Umbreon", MARKETS.uk)).searchParams.get("ebaySite"), "ebay.co.uk");
const ukUmbreon = { ...umbreon, currency: "GBP" };
assert.equal(judgeListing(ukUmbreon, row("Pokemon 2021 Umbreon VMAX 215/203 Alt Art Evolving Skies PSA 10", 2700, { soldCurrency: "GBP" })).used, true);
assert.match(judgeListing(ukUmbreon, row("Pokemon 2021 Umbreon VMAX 215/203 Alt Art Evolving Skies PSA 10", 3400, { soldCurrency: "USD" })).reason, /priced in USD, not GBP/);
assert.match(judgeListing(umbreon, row("Pokemon 2021 Umbreon VMAX 215/203 Alt Art Evolving Skies PSA 10", 2700, { soldCurrency: "GBP" })).reason, /priced in GBP, not USD/);

// ---- Daily cap on new lookups (memory store when no Blob token) ----
import { claimDailyLookups, dailyLimit, DailyLimitError } from "../lib/dailyLimit.ts";
assert.equal(dailyLimit({}), 26);
assert.equal(dailyLimit({ DAILY_LOOKUP_LIMIT: "40" }), 40);
assert.equal(dailyLimit({ DAILY_LOOKUP_LIMIT: "zero" }), 26);
const capDay = new Date("2030-01-01T12:00:00Z");
assert.deepEqual(await claimDailyLookups(3, capDay, 5), { used: 3, limit: 5 });
assert.deepEqual(await claimDailyLookups(2, capDay, 5), { used: 5, limit: 5 });
await assert.rejects(claimDailyLookups(1, capDay, 5), (error) => error instanceof DailyLimitError && /limit of 5 new searches is used up/.test(error.message));
// A batch that would go over is refused whole, and nothing is counted.
const capDay2 = new Date("2030-01-02T12:00:00Z");
await claimDailyLookups(4, capDay2, 5);
await assert.rejects(claimDailyLookups(3, capDay2, 5), /1 left, this needs 3/);
assert.deepEqual(await claimDailyLookups(1, capDay2, 5), { used: 5, limit: 5 });

// ---- Ungraded (raw) value from eBay: real titles from live runs, 28 Nov 2026 ----
import { rawLooksRight, summarizeRaw } from "../lib/tcgGrading/listings.ts";
import { rawSearchKeyword } from "../lib/tcgGrading/cards.ts";
assert.equal(rawSearchKeyword({ card: pkCard, version: base }), "Charizard 4/102 -PSA -CGC -BGS -SGC -graded -slab");
const rawReason = (target, title, extra = {}) => judgeListing(target, row(title, 100, extra), "raw").reason;
// Umbreon VMAX 215/203 raw search: merchandise, fakes, damaged, graded.
assert.match(rawReason(umbreon, "Pokémon Umbreon VMAX Evolving Skies  Moonbreon 215/203 Credit Card Sticker Decal"), /not a single card/);
assert.match(rawReason(umbreon, "Umbreon VMAX  215/203 Card Rug 24x36\"  Pokemon Evolving Skies Carpet"), /not a single card/);
assert.match(rawReason(umbreon, "READ Pokemon Umbreon Vmax 215/203 Soft Warm Plush Blanket 50x60"), /not a single card/);
assert.match(rawReason(umbreon, "Pokemon Umbreon VMAX 215/203 Evolving Skies Extended Art Binder Insert 9-Pocket"), /not a single card/);
assert.match(rawReason(umbreon, "Umbreon Vmax 215/203 Evolving Skies Holo Textured *Fan Art*"), /not a genuine card/);
assert.match(rawReason(umbreon, "Umbreon VMAX 215/203 Evolving Skies Alt Art Damaged (Please Read)"), /damaged, played/);
assert.match(rawReason(umbreon, "Umbreon VMAX 215/203 Evolving Skies PSA 10"), /names a grading company/);
assert.equal(judgeListing(umbreon, row("Umbreon VMAX 215/203 Secret Rare Alt Art Full Art Holo Evolving Skies NM/M CLEAN", 1475), "raw").used, true);
// Dragonite 52/108 on eBay.co.uk: "LP" abbreviation; "HP160" is the card's HP, not a condition.
const dragoniteTarget = { game: "pokemon", name: "Dragonite", number: "52", printedTotal: 108, variantTags: [], language: "english", currency: "GBP" };
assert.match(rawReason(dragoniteTarget, "Dragonite 52/108 Holo Rare Roaring Skies Pokemon LP", { soldCurrency: "GBP" }), /damaged, played/);
assert.equal(judgeListing(dragoniteTarget, row("Pokemon TCG Dragonite 52/108 Roaring Skies Holo Rare Delta Plus Stage 2 HP160", 22.91, { soldCurrency: "GBP" }), "raw").used, true);
// OP05-119 alt art raw search: counterfeits and reprints at $8-25.
const gear5aa = { ...gear5, variantTags: ["alt-art"], rarity: "SEC" };
assert.match(rawReason(gear5aa, "One Piece Monkey D. Luffy Gear 5 OP05-119 SR Alt Art Collection Card", { location: "China" }), /not a genuine card/);
assert.match(rawReason(gear5aa, "Bandai One Piece Card Game Monkey D. Luffy OP05-119 SR Alt Art Holo JP"), /Japanese|SR/);
assert.match(rawReason(gear5aa, "Monkey D. Luffy One Piece OP05-119 Super Rare Holo Alt Art"), /listing says SR \(Super Rare\), but this card is SEC/);
assert.match(rawReason(gear5aa, "PROXYYY!!!!!!!! Monkey D. Luffy OP05-119 Alternate Art Foil English"), /not a genuine card/);
assert.match(rawReason(gear5aa, "Bandai One Piece Card Game Monkey D. Luffy OP05-119 SEC Alt Art Foil EN PRB"), /different version \(listing is prb\)/);
assert.match(rawReason(gear5aa, "One Piece Monkey D. Luffy OP05-119 SEC Alt Art Foil English", { location: "Hong Kong" }), /China \/ Hong Kong/);
assert.match(rawReason(gear5aa, "[NM] Monkey.D.Luffy ONE PIECE OP05-119 SEC Parallel Awakening of New Era 15No63", { location: "Japan" }), /shipped from Japan without saying English/);
assert.equal(judgeListing(gear5aa, row("One Piece TCG Monkey.D.Luffy OP05-119 Secret Rare Alternate Art Foil English", 100, { location: "United States" }), "raw").used, true);
// Fakes outnumbering real copies: centring on the market price keeps the real ones.
const rawMix = [...[8.88, 8.99, 9.99, 10, 12, 14.99, 15, 17.5, 18.32, 19.99, 24.57], ...[96, 100, 129.99, 150, 158, 165.39, 225]]
  .map((p, i) => judgeListing(gear5aa, row(`One Piece TCG Monkey.D.Luffy OP05-119 Secret Rare Alternate Art Foil English #${i}`, p), "raw"));
assert.equal(summarizeRaw(rawMix).median, 14.99, "self-centred: the fakes win and the real copies are thrown out");
const anchored = summarizeRaw(rawMix, 154.02);
assert.equal(anchored.median, 150);
assert.equal(anchored.count, 7);
assert.match(anchored.listings.find((v) => v.price === 8.88).reason, /under a third of the card's market price/);
// The sanity check: only a believable median is used as the ungraded value.
assert.deepEqual(rawLooksRight(1895, 2145.1, 3750), { ok: true, why: null });
assert.equal(rawLooksRight(17.5, 154.02, 425).ok, false);
assert.match(rawLooksRight(17.5, 154.02, 425).why, /counterfeits or a cheaper print/);
assert.equal(rawLooksRight(500, 154.02, 425).ok, false);
assert.equal(rawLooksRight(30, null, 25).ok, false, "never above a 10's price");
assert.equal(rawLooksRight(null, 10, null).ok, false);

// ---- PSA population: choosing the exact PSA card (real /v1/lookup results, 29 Nov 2026) ----
import { choosePsaCard, populationOdds, psaLookupQuery } from "../lib/tcgGrading/population.ts";
const umbreonCard = { game: "pokemon", id: "swsh7-215", name: "Umbreon VMAX", number: "215/203", setName: "Evolving Skies", rarity: "Secret Rare", image: null, versions: [] };
const umbreonHolo = { key: "swsh7-215|holofoil", label: "Holo", rawMarketUsd: 2149, variantTags: [] };
assert.equal(psaLookupQuery(umbreonCard), "Evolving Skies Umbreon VMAX 215");
const umbreonPsa = [
  { spec_id: 7598693, set: "Pokemon Sword & Shield Evolving Skies", number: "215", subject: "Full Art/Umbreon Vmax", variety: "Italian-Secret " },
  { spec_id: 7572215, set: "Pokemon Sword & Shield Evolving Skies", number: "215", subject: "Full Art/Umbreon Vmax", variety: "Portuguese-Secret" },
  { spec_id: 7992344, set: "Pokemon Sword & Shield Evolving Skies", number: "215", subject: "Full Art/Umbreon Vmax", variety: "Spanish-Secret" },
  { spec_id: 5710675, set: "Pokemon Sword & Shield Evolving Skies", number: "215", subject: "Full Art/Umbreon Vmax", variety: "Secret" },
  { spec_id: 6803798, set: "Pokemon Sword & Shield Evolving Skies", number: "215", subject: "Full Art/Noctali Vmax", variety: "French-Secret" },
  { spec_id: 5732195, set: "Pokemon Sword & Shield Evolving Skies", number: "214", subject: "Full Art/Umbreon Vmax", variety: "Secret" },
];
assert.equal(choosePsaCard(umbreonPsa, umbreonCard, umbreonHolo, "english")?.spec_id, 5710675, "English print, not the Italian one CompsAPI's loose match picked");
const luffyCard = { game: "onepiece", id: "OP05-119", name: "Monkey.D.Luffy", number: "OP05-119", setName: "Awakening of the New Era", rarity: "SEC", image: null, versions: [] };
const luffyPsa = [
  { spec_id: 9453354, set: "One Piece Japanese OP05-Awakening of the New Era", number: "119", subject: "Monkey D. Luffy", variety: null },
  { spec_id: 9454309, set: "One Piece Japanese OP05-Awakening of the New Era", number: "119", subject: "Monkey D. Luffy", variety: "Alternate Art" },
  { spec_id: 10080215, set: "One Piece OP05-Awakening of the New Era", number: "119", subject: "Monkey D. Luffy", variety: "Manga Alternate Art" },
  { spec_id: 10080213, set: "One Piece OP05-Awakening of the New Era", number: "119", subject: "Monkey D. Luffy", variety: "Alternate Art" },
  { spec_id: 10080309, set: "One Piece OP05-Awakening of the New Era", number: "119", subject: "Monkey D. Luffy", variety: null },
  { spec_id: 10252454, set: "One Piece Simplified Chinese OP05-Awakening of the New Era", number: "119", subject: "Monkey D. Luffy", variety: "Alternate Art" },
  { spec_id: 12372836, set: "One Piece OP09-Emperors in the New World", number: "119", subject: "Monkey D. Luffy", variety: null },
];
const opVersion = (label, variantTags) => ({ key: `OP05-119|${label}`, label, rawMarketUsd: null, variantTags });
assert.equal(choosePsaCard(luffyPsa, luffyCard, opVersion("Alternate Art", ["alt-art"]), "english")?.spec_id, 10080213);
assert.equal(choosePsaCard(luffyPsa, luffyCard, opVersion("Base", []), "english")?.spec_id, 10080309, "not the OP09 reprint");
assert.equal(choosePsaCard(luffyPsa, luffyCard, opVersion("Manga", ["manga"]), "english")?.spec_id, 10080215);
assert.equal(choosePsaCard(luffyPsa, luffyCard, opVersion("Alternate Art", ["alt-art"]), "japanese")?.spec_id, 9454309);
assert.equal(choosePsaCard(luffyPsa, luffyCard, opVersion("Promo", ["promo"]), "english"), null, "promos: no confident match");
const dragoniteCard = { game: "pokemon", id: "xy6-52", name: "Dragonite", number: "52/108", setName: "Roaring Skies", rarity: "Rare", image: null, versions: [] };
const dragonitePsa = [
  { spec_id: 2544208, set: "Pokemon XY Roaring Skies", number: "052", subject: "Dragonite-Holo", variety: "2016 Evolutions Blister" },
  { spec_id: 2305376, set: "Pokemon XY Roaring Skies", number: "052", subject: "Dragonite-Reverse Foil", variety: null },
  { spec_id: 2173081, set: "Pokemon XY Roaring Skies", number: "052", subject: "Dragonite-Holo", variety: null },
  { spec_id: 4719415, set: "Pokemon XY Roaring Skies", number: "052", subject: "Dragonite", variety: "Storm Rider Theme Deck" },
];
assert.equal(choosePsaCard(dragonitePsa, dragoniteCard, { key: "xy6-52|holofoil", label: "Holo", rawMarketUsd: 29.7, variantTags: [] }, "english")?.spec_id, 2173081);
assert.equal(choosePsaCard(dragonitePsa, dragoniteCard, { key: "xy6-52|reverseHolofoil", label: "Reverse Holo", rawMarketUsd: 30.66, variantTags: ["reverse-holo"] }, "english")?.spec_id, 2305376);
// Two equally good candidates: refuse rather than guess.
assert.equal(choosePsaCard([dragonitePsa[2], { ...dragonitePsa[2], spec_id: 1 }], dragoniteCard, { key: "x", label: "Holo", rawMarketUsd: null, variantTags: [] }, "english"), null);
// Grade counts -> odds that add up to 100 ('authentic' ignored, half grades folded down).
const popOdds = populationOdds({ authentic: { total: 1 }, "1": { total: 4 }, "7": { total: 4 }, "8": { total: 15 }, "8.5": { total: 1 }, "9": { total: 60 }, "10": { total: 59 } });
assert.deepEqual(popOdds, { 10: 41, 9: 42, 8: 11, 7: 6 });
assert.equal(Object.values(popOdds).reduce((a, b) => a + b, 0), 100);
assert.equal(populationOdds({ authentic: { total: 3 } }), null);

// Older saved sales fill in thin grades only, back to OLDER_SALES_DAYS (365), marked older.
{
  const { applySaleWindow } = await import("../lib/tcgGrading/listings.ts");
  const at = (title, date) => judgeListing(zard([]), row(title, 100, { endedAt: date + "T00:00:00Z" }));
  const out = applySaleWindow([
    at("Charizard 4/102 PSA 10", "2026-11-20"),
    at("Charizard 4/102 PSA 10", "2026-07-01"),
    ...["2026-11-01", "2026-11-02", "2026-11-03"].map((d) => at("Charizard 4/102 PSA 9", d)),
    at("Charizard 4/102 PSA 9", "2026-07-01"),
    at("Charizard 4/102 PSA 8", "2026-03-01"),
  ], "2026-09-05", "2026-06-07", 90);
  assert.equal(out[0].used, true);
  assert.equal(out[1].used, true);
  assert.equal(out[1].older, true);
  assert.equal(out[5].used, false);
  assert.match(out[5].reason, /enough recent sales/);
  assert.equal(out[6].used, false);
  assert.match(out[6].reason, /older than 365 days/);
}

// Beta codes: one account per code, switch-off locks it; per-account daily cap.
{
  const beta = await import("../lib/beta.ts");
  const [a, b] = await beta.createCodes(2, "test");
  assert.match(a.code, /^[A-HJ-NP-Z2-9]{8}$/);
  await beta.redeemCode("user_1", "one@example.com", beta.formatCode(a.code).toLowerCase());
  assert.equal(await beta.isMember("user_1"), true);
  await beta.redeemCode("user_1", "one@example.com", a.code); // same account again is fine
  await assert.rejects(beta.redeemCode("user_2", null, a.code), /already been used/);
  await assert.rejects(beta.redeemCode("user_2", null, "NOPE-NOPE"), /isn't valid/);
  assert.equal(await beta.isMember("user_2"), false);
  await beta.setCodeDisabled(a.code, true);
  assert.equal(await beta.isMember("user_1"), false);
  await assert.rejects(beta.redeemCode("user_3", null, a.code), /isn't valid/);
  await beta.redeemCode("user_2", null, b.code);
  assert.equal(await beta.isMember("user_2"), true);
}

// Free Best Offer re-check: which rows are asked about, and how answers apply.
{
  const { rowsToRecheck, applyOfferAnswers, toSoldRow } = await import("../lib/tcgGrading/soldSearch.ts");
  const now = Date.parse("2026-12-04T12:00:00Z");
  const pending = toSoldRow({ itemId: "111", title: "Charizard 4/102 PSA 9", url: "https://www.ebay.com/itm/111", soldPrice: "200", endedAt: "2026-12-03T00:00:00Z", bestOfferAccepted: true, acceptedOfferPrice: null, acceptedOfferPriceStatus: "pending" });
  assert.equal(pending.offerStatus, "pending");
  const old = { ...pending, itemId: "222", endedAt: "2026-11-01T00:00:00Z" };
  const gone = { ...pending, itemId: "333", offerStatus: "not_available" };
  const justAsked = { ...pending, itemId: "444", offerCheckedAt: "2026-12-04T11:30:00Z" };
  const fromUrl = { ...pending, itemId: null, url: "https://www.ebay.com/itm/555?nordt=true" };
  assert.deepEqual(rowsToRecheck([pending, old, gone, justAsked, fromUrl], now).map((r) => r.itemId ?? "url"), ["111", "url"]);
  const applied = applyOfferAnswers([pending, fromUrl], [
    { itemId: "111", acceptedOfferPrice: "150.00", acceptedOfferPriceStatus: "found" },
    { itemId: "555", acceptedOfferPrice: null, acceptedOfferPriceStatus: "not_available" },
  ], "2026-12-04T12:00:00Z");
  assert.equal(applied.found, 1);
  assert.equal(applied.rows[0].soldPrice, 150);
  assert.equal(applied.rows[0].askingPrice, "200");
  assert.equal(applied.rows[0].bestOfferPaid, true);
  assert.equal(applied.rows[0].isBestOfferAccepted, false);
  assert.equal(judgeListing(zard([]), applied.rows[0]).used, true);
  assert.equal(applied.rows[1].offerStatus, "not_available");
  assert.equal(judgeListing(zard([]), applied.rows[1]).used, false);
}

console.log("Cert dedupe, trend, odds, PSA tiers, typed versions, search terms, live-run regressions, CompSniper rows, outliers, headline, TCGdex mapping, sold-listing sources, UK market, daily cap, ungraded eBay value and PSA population matching all pass. Beta codes and per-account limits pass. Best Offer re-check passes. Older-sale window passes.");

// ---- 12-month sold history (CompSniper /v1/research/sold) ----
// Rows trimmed from live responses on 10 Dec 2026: "umbreon vmax 215/203 psa"
// on ebay.com, and "umbreon vmax 215/203 bgs" on ebay.co.uk (returned in USD).
import { historyToSoldRow, mergeOlder, thinCompanies, historyUrl } from "../lib/tcgGrading/soldSearch.ts";
{
  const live = JSON.parse(`{"us": [{"itemId": "117555111008", "title": "2021 POKEMON SWORD & SHIELD EVOLVING SKIES SECRET FULL ART/UMBREON VMAX PSA 9", "itemUrl": "https://www.ebay.com/itm/117555111008", "imageUrl": "https://i.ebayimg.com/00/s/MTYwMFg5NTI=/z/CdgAAeSw9g1qx02~/$_1.JPG?set_id=8800005007", "recordType": "single_unit_listing", "soldUnits": 1, "soldPrice": {"amount": "1999.00", "currency": "USD", "display": "$ 1,999.00"}, "soldDate": "2026-12-10"}, {"itemId": "128211224160", "title": null, "itemUrl": "https://www.ebay.com/itm/128211224160", "imageUrl": null, "recordType": "listing_aggregate", "soldUnits": 9, "soldPrice": null, "soldDate": null}, {"itemId": "377704058256", "title": "Pokemon TCG Umbreon Vmax 215/203 Evolving Skies Alternate Art Secret Rare PSA 10", "itemUrl": "https://www.ebay.com/itm/377704058256", "imageUrl": "https://i.ebayimg.com/00/s/MTYwMFg5NDY=/z/u7MAAeSwfLRrEwfu/$_1.JPG?set_id=8800005007", "recordType": "single_unit_listing", "soldUnits": 1, "soldPrice": {"amount": "3199.99", "currency": "USD", "display": "$ 3,199.99"}, "soldDate": "2026-12-09"}], "uk": [{"itemId": "287407001538", "title": "BGS 9.5 UMBREON VMAX 215/203 | Evolving Skies Alt Art Pokemon Card", "itemUrl": "https://www.ebay.com/itm/287407001538", "imageUrl": "https://i.ebayimg.com/00/s/MTYwMFgxMjAw/z/P38AAeSwmWhqMk3z/$_1.JPG?set_id=8800005007", "recordType": "single_unit_listing", "soldUnits": 1, "soldPrice": {"amount": "3461.86", "currency": "USD", "display": "$ 3,461.86"}, "soldDate": "2026-09-11"}, {"itemId": "407122616630", "title": "Pok\\u00e9mon : Umbreon VMAX Alt Art 215/203 BGS 9.5", "itemUrl": "https://www.ebay.com/itm/407122616630", "imageUrl": "https://i.ebayimg.com/images/g/P~oAAeSw1bNqc14e/s-l1600.png", "recordType": "single_unit_listing", "soldUnits": 1, "soldPrice": {"amount": "2843.61", "currency": "USD", "display": "$ 2,843.61"}, "soldDate": "2026-09-09"}, {"itemId": "206212809396", "title": "BGS 9.5 PSA 10 Umbreon VMAX (Alternate Art Secret) 215/203 Evolving Skies Holo", "itemUrl": "https://www.ebay.com/itm/206212809396", "imageUrl": "https://i.ebayimg.com/00/s/MTU5OVgxMTk5/z/BoQAAeSweSZp4Aon/$_1.JPG?set_id=8800005007", "recordType": "single_unit_listing", "soldUnits": 1, "soldPrice": {"amount": "2703.20", "currency": "USD", "display": "$ 2,703.20"}, "soldDate": "2026-04-21"}]}`);
  const us = live.us.map((r) => historyToSoldRow(r, MARKETS.us, null));
  assert.equal(us[0].soldPrice, 1999);
  assert.equal(us[0].soldCurrency, "USD");
  assert.equal(us[0].endedAt, "2026-12-10");
  assert.equal(us[0].fromHistory, true);
  assert.equal(us.filter((r) => r === null).length, 1, "multi-unit aggregate row has no title and is skipped");
  const umbreon = { game: "pokemon", name: "Umbreon VMAX", number: "215", printedTotal: 203, variantTags: [], language: "english" };
  assert.equal(judgeListing(umbreon, us[0]).grade?.label, "PSA 9");

  // UK: converted back to pounds at the sale-date rate, or left out without a rate.
  const ukNoRate = live.uk.map((r) => historyToSoldRow(r, MARKETS.uk, null));
  assert.ok(ukNoRate.every((r) => r === null), "no exchange rate -> no UK history rows");
  const uk = live.uk.map((r) => historyToSoldRow(r, MARKETS.uk, (date) => (date >= "2026-09-01" ? 0.74 : 0.7396)));
  assert.equal(uk[0].soldCurrency, "GBP");
  assert.equal(uk[0].convertedFrom, "USD");
  assert.equal(uk[0].soldPrice, Math.round(3461.86 * 0.74 * 100) / 100);
  const ukVerdict = judgeListing({ ...umbreon, currency: "GBP" }, uk[0]);
  assert.equal(ukVerdict.converted, true);
  assert.equal(ukVerdict.grade?.label, "BGS 9.5");

  // Only companies with a thin key grade get a history search.
  const recent = (title) => ({ title, endedAt: "2026-12-01", soldPrice: 1, soldCurrency: "USD", url: "u" });
  const many = [...Array(3)].flatMap(() => [recent("Umbreon VMAX 215/203 PSA 10"), recent("Umbreon VMAX 215/203 PSA 9"), recent("Umbreon VMAX 215/203 BGS 9")]);
  assert.deepEqual(thinCompanies(many, "2026-09-11", umbreon), ["CGC", "BGS"]);
  // Sales of another card don't count towards "enough".
  const wrongCard = [...Array(3)].flatMap(() => [recent("Umbreon VMAX 95/203 PSA 10"), recent("Umbreon VMAX 95/203 PSA 9")]);
  assert.deepEqual(thinCompanies(wrongCard, "2026-09-11", umbreon), ["PSA", "CGC", "BGS"]);

  // History never overwrites a row we hold, except an unresolved Best Offer (gets the paid price).
  const held = { itemId: "1", title: "held", soldPrice: 500, soldCurrency: "USD", url: "u1", endedAt: "2026-05-01", isBestOfferAccepted: true };
  const other = { itemId: "2", title: "keep", soldPrice: 100, soldCurrency: "USD", url: "u2", endedAt: "2026-05-02" };
  const merged = mergeOlder([held, other], [
    { itemId: "1", title: "h", soldPrice: 420, soldCurrency: "USD", url: "u1", endedAt: "2026-05-01", fromHistory: true },
    { itemId: "2", title: "x", soldPrice: 999, soldCurrency: "USD", url: "u2", endedAt: "2026-05-02", fromHistory: true },
    { itemId: "3", title: "new", soldPrice: 300, soldCurrency: "USD", url: "u3", endedAt: "2026-04-01", fromHistory: true },
  ]);
  assert.equal(merged.length, 3);
  const bo = merged.find((r) => r.itemId === "1");
  assert.equal(bo.soldPrice, 420);
  assert.equal(bo.askingPrice, 500);
  assert.equal(bo.isBestOfferAccepted, false);
  assert.equal(merged.find((r) => r.itemId === "2").soldPrice, 100);

  const url = new URL(historyUrl("Umbreon VMAX 215/203 BGS", MARKETS.uk, Date.parse("2026-12-10T12:00:00Z")));
  assert.equal(url.searchParams.get("startDate"), "2025-12-10");
  assert.equal(url.searchParams.get("endDate"), "2026-12-10");
  assert.equal(url.searchParams.get("ebaySite"), "ebay.co.uk");
  assert.equal(url.searchParams.get("limit"), "50");
}
console.log("12-month sold history passes.");

// ---- Promo versions that share one number (ST10-006, live 10 Dec 2026) ----
// The Dallas version counted 1st Anniversary Set and Ultra Deck sales.
import { identityWordsFor } from "../lib/tcgGrading/cards.ts";
{
  assert.deepEqual(identityWordsFor("One Piece Day Dallas 2025 (Promo)", "Monkey.D.Luffy"), ["day", "dallas"]);
  assert.deepEqual(identityWordsFor("English Version 1st Anniversary Set (Promo)", "Monkey.D.Luffy"), ["1st", "anniversary"]);
  assert.deepEqual(identityWordsFor("Base (Promo)", "Monkey.D.Luffy"), []);
  const others = [
    { label: "Treasure Booster Set", words: ["treasure", "booster"] },
    { label: "English Version 1st Anniversary Set", words: ["1st", "anniversary"] },
    { label: "One Piece Day Dallas 2025", words: ["day", "dallas"] },
  ];
  const luffy = (identityWords, label) => ({ game: "onepiece", name: "Monkey.D.Luffy", number: "ST10-006", variantTags: identityWords.length ? ["promo"] : [], language: "english",
    identityWords, otherVersions: others.filter((o) => o.label !== label) });
  const dallas = luffy(["day", "dallas"], "One Piece Day Dallas 2025");
  const anniversary = luffy(["1st", "anniversary"], "English Version 1st Anniversary Set");
  const base = luffy([], "");
  const t = (title) => row(title, 100);
  const live = [
    "2024 One Piece Three Captains Monkey D Luffy Rare 1st Anniversary ST10-006 PSA 9",
    "MONKEY.D.LUFFY PSA 10 2024 ONE PIECE 1ST PROSPECT ANN SET #ST10-006 PROMO 2115",
    "2024 One Piece 1st Anniversary Monkey.D.Luffy Promo #ST10-006 BGS 9.5 GEM MINT",
  ];
  for (const title of live) assert.equal(judgeListing(dallas, t(title)).used, false, title);
  assert.equal(judgeListing(anniversary, t(live[0])).used, true);
  assert.equal(judgeListing(anniversary, t(live[2])).used, true);
  assert.equal(judgeListing(anniversary, t(live[1])).used, false, "'1ST ... ANN SET' doesn't say anniversary");
  // "day" alone isn't enough (both live false matches).
  assert.equal(judgeListing(dallas, t("2023 One Piece The Three Captains ST10 Monkey D. Luffy Rare Day #ST10-006 PSA 9")).used, false);
  assert.equal(judgeListing(dallas, t("One Piece Card Game - Monkey.D.Luffy - ST10-006 One Piece Day 24 Promo - BGS 10")).used, false);
  assert.equal(judgeListing(dallas, t("One Piece Day Dallas 2025 Monkey.D.Luffy ST10-006 Promo PSA 10")).used, true);
  assert.match(judgeListing(dallas, t("One Piece Monkey.D.Luffy ST10-006 Ultra Deck Three Captains CGC 10")).reason, /doesn't name this version/);
  assert.match(judgeListing(base, t(live[0])).reason, /another version/);
  assert.equal(judgeListing(base, t("One Piece Monkey.D.Luffy ST10-006 Ultra Deck Three Captains CGC 10")).used, true);
}

// PSA population for promo versions: PSA's own set / variety must name the version.
{
  assert.equal(psaLookupQuery({ name: "Monkey.D.Luffy", number: "ST10-006", setName: "Ultra Deck: The Three Captains" }, { identityWords: ["1st", "anniversary"] }), "Monkey D Luffy 1st anniversary 006");
  // CompsAPI /v1/lookup "luffy ST10-006", 10 Dec 2026 (trimmed).
  const candidates = [
    { spec_id: 9946537, subject: "Monkey D. Luffy", set: "One Piece Ultra Deck ST10-the Three Captains", number: "006", variety: null },
    { spec_id: 11404431, subject: "Monkey D. Luffy", set: "One Piece English Version 1st Anniversary Set", number: "006", variety: null },
    { spec_id: 10960100, subject: "Monkey D. Luffy", set: "One Piece Simplified Chinese 1st Anniversary Set", number: "006", variety: null },
    { spec_id: 11625995, subject: "Monkey D. Luffy", set: "One Piece Japanese Promos", number: "006", variety: "One Piece Day" },
    { spec_id: 11847319, subject: "Monkey D. Luffy", set: "One Piece Promos", number: "006", variety: "Treasure Boosters Set" },
  ];
  const card = { game: "onepiece", id: "ST10-006", name: "Monkey.D.Luffy", number: "ST10-006", setName: "Ultra Deck: The Three Captains", rarity: "SR", versions: [] };
  const v = (identityWords) => ({ key: "k", label: "l", rawMarketUsd: null, variantTags: identityWords ? ["promo"] : [], identityWords });
  assert.equal(choosePsaCard(candidates, card, v(["1st", "anniversary"]), "english")?.spec_id, 11404431);
  assert.equal(choosePsaCard(candidates, card, v(["treasure", "booster"]), "english")?.spec_id, 11847319);
  assert.equal(choosePsaCard(candidates, card, v(["day", "dallas"]), "english"), null, "PSA only lists the Japanese One Piece Day print");
  assert.equal(choosePsaCard(candidates, card, v(undefined), "english")?.spec_id, 9946537);
}
console.log("Promo versions sharing a number pass.");

// ---- Alt sales (CompSniper /v1/alt) ----
// Alt search results and sales below are real responses from 14 Dec 2026.
{
  const { altCandidates, altSaleToRow, compareWithEbay, confirmed, contradicted, mergeAlt, altSearchKeyword } = await import("../lib/tcgGrading/altSales.ts");
  const { altGradeOf, judgeListing: judge } = await import("../lib/tcgGrading/listings.ts");
  const ALT_ST10 = [{"assetId": "76c8c4c1-4cee-48c2-8429-2cdd382fab15", "name": "2024 Promotional Cards English Treasure Booster Monkey D. Luffy #ST10-006", "set": "Promotional Cards", "variety": "English Treasure Booster", "cardNumber": "ST10-006", "printRun": null, "url": "https://alt.xyz/research/76c8c4c1-4cee-48c2-8429-2cdd382fab15"}, {"assetId": "cb946081-13e1-4bb0-8ae6-e3ec0a04da6d", "name": "2022 Promotional Cards - English One Piece Day Monkey D. Luffy #ST10-006", "set": "Promotional Cards - English", "variety": "One Piece Day", "cardNumber": "ST10-006", "printRun": null, "url": "https://alt.xyz/research/cb946081-13e1-4bb0-8ae6-e3ec0a04da6d"}, {"assetId": "80030d94-f66a-466b-996c-d4ae74ce043c", "name": "2023 Gathering of the Three Captains English Monkey D. Luffy #ST10-006", "set": "Gathering of the Three Captains", "variety": "English", "cardNumber": "ST10-006", "printRun": null, "url": "https://alt.xyz/research/80030d94-f66a-466b-996c-d4ae74ce043c"}, {"assetId": "67a98593-8089-46e6-bf61-887725597746", "name": "2024 One Piece Treasure Boosters Set Monkey D. Luffy #ST10-006", "set": "One Piece Treasure Boosters Set", "variety": null, "cardNumber": "ST10-006", "printRun": null, "url": "https://alt.xyz/research/67a98593-8089-46e6-bf61-887725597746"}] ;
  const ALT_UMBREON = [{"assetId": "76cfa026-b351-425e-98a3-1933fe193b97", "name": "2021 Pokemon Sword and Shield Evolving Skies Italian Umbreon Vmax #215", "set": "Pokemon Sword and Shield Evolving Skies", "variety": "Italian", "cardNumber": "215", "printRun": null, "url": "https://alt.xyz/research/76cfa026-b351-425e-98a3-1933fe193b97"}, {"assetId": "39e799b9-394e-4491-a58b-86b61603439e", "name": "2021 Pokemon Sword and Shield Evolving Skies German Umbreon Vmax #215", "set": "Pokemon Sword and Shield Evolving Skies", "variety": "German", "cardNumber": "215", "printRun": null, "url": "https://alt.xyz/research/39e799b9-394e-4491-a58b-86b61603439e"}, {"assetId": "c5f0a6c5-77f9-40d2-b1e8-00403be94756", "name": "2021 Pokemon Sword and Shield Evolving Skies French Umbreon Vmax #215", "set": "Pokemon Sword and Shield Evolving Skies", "variety": "French", "cardNumber": "215", "printRun": null, "url": "https://alt.xyz/research/c5f0a6c5-77f9-40d2-b1e8-00403be94756"}, {"assetId": "77a55a24-d40c-4a0a-9ddb-c2b57d29b3eb", "name": "2021 Pokemon Sword and Shield Evolving Skies Portuguese Umbreon Vmax #215", "set": "Pokemon Sword and Shield Evolving Skies", "variety": "Portuguese", "cardNumber": "215", "printRun": null, "url": "https://alt.xyz/research/77a55a24-d40c-4a0a-9ddb-c2b57d29b3eb"}, {"assetId": "92513e57-7a3e-4a57-8fe2-b0ca0230bcb3", "name": "2021 Pokemon Sword and Shield Evolving Skies Secret Rare Umbreon Vmax #215", "set": "Pokemon Sword and Shield Evolving Skies", "variety": "Secret Rare", "cardNumber": "215", "printRun": null, "url": "https://alt.xyz/research/92513e57-7a3e-4a57-8fe2-b0ca0230bcb3"}] ;
  const ALT_CHARIZARD = [{"assetId": "1e1e283f-2c8d-4870-b1ac-10100551cd6c", "name": "2021 Pokemon Sword and Shield Celebrations Classic Collection Base Set Holo Charizard #4", "set": "Pokemon Sword and Shield Celebrations Classic Collection Base Set", "variety": "Holo", "cardNumber": "4", "printRun": null, "url": "https://alt.xyz/research/1e1e283f-2c8d-4870-b1ac-10100551cd6c"}, {"assetId": "3b486ef6-cc86-4f15-89db-0cf9b4bd0c6d", "name": "1999 Pokemon Base Set Shadowless Holo Charizard #4", "set": "Pokemon Base Set", "variety": "Shadowless Holo", "cardNumber": "4", "printRun": null, "url": "https://alt.xyz/research/3b486ef6-cc86-4f15-89db-0cf9b4bd0c6d"}, {"assetId": "d4814b9a-b350-4cd6-88a8-61b0b6ef3a44", "name": "1999 Pokemon Base Set Spanish Holo Charizard #4", "set": "Pokemon Base Set Spanish", "variety": "Holo", "cardNumber": "4", "printRun": null, "url": "https://alt.xyz/research/d4814b9a-b350-4cd6-88a8-61b0b6ef3a44"}, {"assetId": "b96714ef-ee11-4e74-9e8a-591b4380625c", "name": "1999 Pokemon Base Set Italian Holo Charizard #4", "set": "Pokemon Base Set", "variety": "Italian Holo", "cardNumber": "4", "printRun": null, "url": "https://alt.xyz/research/b96714ef-ee11-4e74-9e8a-591b4380625c"}, {"assetId": "e5c5faea-533f-48fe-8013-a918d87a8b52", "name": "1999 Pokemon Base Set 1st Edition Holo Charizard #4", "set": "Pokemon Base Set", "variety": "1st Edition Holo", "cardNumber": "4", "printRun": null, "url": "https://alt.xyz/research/e5c5faea-533f-48fe-8013-a918d87a8b52"}, {"assetId": "1a4b189f-9f4a-4e4f-8a53-1535788f4150", "name": "2021 Pokemon Sword and Shield Celebrations Base Set 25th Anniversary Classic Collection Charizard #4", "set": "Pokemon Sword and Shield Celebrations Base Set", "variety": "25th Anniversary Classic Collection", "cardNumber": "4", "printRun": null, "url": "https://alt.xyz/research/1a4b189f-9f4a-4e4f-8a53-1535788f4150"}] ;
  const ALT_SHANKS = [{"assetId": "828ed9a2-ae6f-4e75-8b8e-a750ed17cc36", "name": "2022 One Piece Romance Dawn Japanese Manga Alternate Art Shanks #OP01-120", "set": "One Piece Romance Dawn Japanese", "variety": "Manga Alternate Art", "cardNumber": "OP01-120", "printRun": null, "url": "https://alt.xyz/research/828ed9a2-ae6f-4e75-8b8e-a750ed17cc36"}, {"assetId": "cca55ed9-f3b5-4d34-a0a2-04afd30b8063", "name": "2023 One Piece Japanese Official Event Prize Asia Shanks #OP01-120 /1065", "set": "One Piece Japanese", "variety": "Official Event Prize Asia", "cardNumber": "OP01-120", "printRun": "1065", "url": "https://alt.xyz/research/cca55ed9-f3b5-4d34-a0a2-04afd30b8063"}, {"assetId": "8c1a2cd8-b6c9-4493-b8bc-3100e5c2731f", "name": "2024 One Piece the Best Premium Booster Manga Art Shanks #OP01-120", "set": "One Piece the Best Premium Booster", "variety": "Manga Art", "cardNumber": "OP01-120", "printRun": null, "url": "https://alt.xyz/research/8c1a2cd8-b6c9-4493-b8bc-3100e5c2731f"}, {"assetId": "9aa974fd-4e1d-4f23-999f-6313757954d0", "name": "2024 Premium Booster:The Best English Shanks #OP01-120", "set": "Premium Booster:The Best", "variety": "English", "cardNumber": "OP01-120", "printRun": null, "url": "https://alt.xyz/research/9aa974fd-4e1d-4f23-999f-6313757954d0"}, {"assetId": "dc0acd56-de84-4d65-90a9-1d2ebc1b285c", "name": "2022 One Piece Japanese Romance Dawn Alternate Art Parallel Shanks #OP01-120", "set": "One Piece Japanese Romance Dawn", "variety": "Alternate Art Parallel", "cardNumber": "OP01-120", "printRun": null, "url": "https://alt.xyz/research/dc0acd56-de84-4d65-90a9-1d2ebc1b285c"}, {"assetId": "e9be56b1-9686-4b99-bae8-228283de87d8", "name": "2022 One Piece Romance Dawn Japanese Shanks Sec #OP01-120", "set": "One Piece Romance Dawn Japanese", "variety": null, "cardNumber": "OP01-120", "printRun": null, "url": "https://alt.xyz/research/e9be56b1-9686-4b99-bae8-228283de87d8"}] ;
  const ALT_ST10_SALES = [{"id": "ca1fd840-1a67-4a62-b945-a2e76d275ed1", "soldDate": "2026-12-06", "price": 875, "venue": "eBay", "saleType": "best_offer", "grader": "PSA", "grade": "10", "autographGrade": null, "url": "https://www.ebay.com/itm/137990971633", "countedByAlt": true, "skippedReason": null}, {"id": "bb923729-b8e1-4017-aac6-2b2492727dc3", "soldDate": "2026-12-03", "price": 307, "venue": "eBay", "saleType": "auction", "grader": "PSA", "grade": "9", "autographGrade": null, "url": "https://www.ebay.com/itm/920188522535", "countedByAlt": false, "skippedReason": "RELISTED"}, {"id": "fb85b0ba-fea0-4f75-a6dc-52a15aab1007", "soldDate": "2026-12-12", "price": 360, "venue": "eBay", "saleType": "auction", "grader": "Raw", "grade": null, "autographGrade": null, "url": "https://www.ebay.com/itm/820439795163", "countedByAlt": true, "skippedReason": null}, {"id": "ac721fce-5906-4fc9-87dc-f17253b4eaba", "soldDate": "2026-12-03", "price": 2400, "venue": "Alt", "saleType": "auction", "grader": "BGS", "grade": "10", "autographGrade": null, "url": "https://alt.xyz/item/f8109992-715b-4f54-a4aa-26d2afac2c71", "countedByAlt": true, "skippedReason": null}, {"id": "9c82c8fa-9220-4d61-a081-3585e1894770", "soldDate": "2026-12-09", "price": 1200, "venue": "eBay", "saleType": "auction", "grader": "BGS", "grade": "10", "autographGrade": null, "url": "https://www.ebay.com/itm/377697099811", "countedByAlt": true, "skippedReason": null}] ;

  const st10Words = {
    dallas: { label: "One Piece Day Dallas 2025", words: ["day", "dallas"] },
    treasure: { label: "Treasure Booster Set", words: ["treasure", "booster"] },
    first: { label: "English Version 1st Anniversary Set", words: ["1st", "anniversary"] },
    third: { label: "3rd Anniversary Treasure Campaign Pack", words: ["3rd", "anniversary", "treasure", "campaign"] },
  };
  const st10Card = { game: "onepiece", id: "ST10-006", name: "Monkey.D.Luffy", number: "ST10-006", setName: "Ultra Deck: The Three Captains", rarity: "SR", image: null, versions: [] };
  const dallas = { card: st10Card, version: { key: "ST10-006|promo:ST10-006", label: "One Piece Day Dallas 2025 (Promo)", rawMarketUsd: null, variantTags: ["promo"], identityWords: ["day", "dallas"], otherVersions: [st10Words.treasure, st10Words.first, st10Words.third] } };
  const st10Base = { card: st10Card, version: { key: "ST10-006|ST10-006", label: "Base", rawMarketUsd: null, variantTags: [], otherVersions: Object.values(st10Words) } };
  const ok = (list) => list.filter((c) => !c.why).map((c) => `${c.card.name}${c.named ? " [named]" : ""}`);

  assert.equal(altSearchKeyword(dallas, "english"), "Monkey D Luffy ST10-006");
  // Dallas: Alt's card doesn't say "Dallas", so it's never taken on its name -- only if the sales confirm it.
  assert.deepEqual(ok(altCandidates(ALT_ST10, dallas, "english")), [
    "2022 Promotional Cards - English One Piece Day Monkey D. Luffy #ST10-006",
    "2023 Gathering of the Three Captains English Monkey D. Luffy #ST10-006",
  ]);
  // The deck card: promos and Treasure Booster prints are other versions.
  assert.deepEqual(ok(altCandidates(ALT_ST10, st10Base, "english")), ["2023 Gathering of the Three Captains English Monkey D. Luffy #ST10-006 [named]"]);

  const umbreon = { card: { game: "pokemon", id: "swsh7-215", name: "Umbreon VMAX", number: "215/203", setName: "Evolving Skies", rarity: "Secret Rare", image: null, versions: [] }, version: { key: "swsh7-215|holofoil", label: "Holo", rawMarketUsd: null, variantTags: [] } };
  assert.equal(altSearchKeyword(umbreon, "english"), "Umbreon VMAX 215 Evolving Skies");
  assert.deepEqual(ok(altCandidates(ALT_UMBREON, umbreon, "english")), ["2021 Pokemon Sword and Shield Evolving Skies Secret Rare Umbreon Vmax #215 [named]"]);

  const charizardCard = { game: "pokemon", id: "base1-4", name: "Charizard", number: "4/102", setName: "Base Set", rarity: "Rare", image: null, versions: [] };
  const first = { card: charizardCard, version: { key: "base1-4|1stEdition", label: "1st Edition", rawMarketUsd: null, variantTags: ["1st-edition"] } };
  const unlimited = { card: charizardCard, version: { key: "base1-4|holofoil", label: "Unlimited Holo", rawMarketUsd: null, variantTags: [] } };
  assert.deepEqual(ok(altCandidates(ALT_CHARIZARD, first, "english")), ["1999 Pokemon Base Set 1st Edition Holo Charizard #4 [named]"]);
  // Celebrations reprint, Shadowless, 1st Edition and foreign copies are all other versions; Alt's search didn't return the plain one.
  assert.deepEqual(ok(altCandidates(ALT_CHARIZARD, unlimited, "english")), []);

  const shanksCard = { game: "onepiece", id: "OP01-120", name: "Shanks", number: "OP01-120", setName: "Romance Dawn", rarity: "SEC", image: null, versions: [] };
  const manga = { card: shanksCard, version: { key: "OP01-120|OP01-120_p2", label: "Parallel · Manga · Alternate Art", rawMarketUsd: null, variantTags: ["manga"] } };
  assert.deepEqual(ok(altCandidates(ALT_SHANKS, manga, "english")), [], "Japanese and Premium Booster manga cards are not the English Romance Dawn manga");
  assert.deepEqual(ok(altCandidates(ALT_SHANKS, manga, "japanese")), ["2022 One Piece Romance Dawn Japanese Manga Alternate Art Shanks #OP01-120 [named]"]);

  // Grades as Alt records them.
  assert.equal(altGradeOf("PSA", "10")?.label, "PSA 10");
  assert.equal(altGradeOf("BGS", "10.5")?.label, "BGS 10 Black Label");
  assert.equal(altGradeOf("CGC", "10.5")?.label, "CGC 10 Pristine");
  assert.equal(altGradeOf("BGS", "9.5")?.label, "BGS 9.5");
  assert.equal(altGradeOf("Raw", null), null);
  assert.equal(altGradeOf("PSA", "0"), null);

  const altCard = ALT_ST10[1];
  const target = { game: "onepiece", name: "Monkey.D.Luffy", number: "ST10-006", variantTags: ["promo"], language: "english", currency: "USD", identityWords: ["day", "dallas"] };
  const [bestOffer, relisted, raw, onAlt, bgs] = ALT_ST10_SALES.map((sale) => altSaleToRow(sale, altCard));
  assert.equal(bestOffer.itemId, "137990971633", "an eBay sale keeps its item number, so it merges with our copy");
  assert.equal(onAlt.itemId.startsWith("alt:"), true);
  const v = judge(target, bestOffer);
  assert.equal(v.used, true);
  assert.equal(v.grade.label, "PSA 10");
  assert.equal(v.bestOffer, true);
  assert.equal(v.source, "Alt");
  assert.match(judge(target, relisted).reason, /relisted/);
  assert.equal(judge(target, raw).used, false);
  assert.equal(judge(target, onAlt).used, true);
  assert.equal(judge(target, bgs).grade.company, "BGS");
  assert.equal(judge({ ...target, currency: "GBP" }, bestOffer).used, false, "never mixed into pound prices");
  assert.equal(judge(target, bestOffer, "raw").used, false, "Alt is for graded prices only");

  // Merge: our eBay row wins, except a Best Offer whose price was hidden.
  const ebayHidden = { itemId: "137990971633", title: "Monkey D. Luffy One Piece Day Dallas 2025 ST10-006 PSA 10", url: "https://www.ebay.com/itm/137990971633", endedAt: "2026-12-06", soldPrice: 1100, soldCurrency: "USD", isBestOfferAccepted: true };
  const merged = mergeAlt([ebayHidden], [bestOffer, onAlt]);
  assert.equal(merged.length, 2);
  const fixed = merged.find((r) => r.itemId === "137990971633");
  assert.equal(fixed.soldPrice, 875);
  assert.equal(fixed.askingPrice, 1100);
  assert.equal(fixed.source, undefined, "keeps our title and checks");
  assert.equal(judge(target, fixed).used, true);
  const ebayKnown = { ...ebayHidden, isBestOfferAccepted: false, soldPrice: 900 };
  assert.equal(mergeAlt([ebayKnown], [bestOffer])[0].soldPrice, 900, "a price we already know is not replaced");

  // Confirming a card by shared eBay sales.
  const ours = (id, title) => ({ itemId: id, title, url: `https://www.ebay.com/itm/${id}`, endedAt: "2026-12-01", soldPrice: 1000, soldCurrency: "USD" });
  const sales = ["1", "2", "3", "4"].map((id) => ({ id, url: `https://www.ebay.com/itm/${id}`, soldDate: "2026-12-01", price: 1000, grader: "PSA", grade: "10" }));
  const dallasTitle = "Monkey D. Luffy One Piece Day Dallas 2025 ST10-006 PSA 10";
  const tally = compareWithEbay(sales, [ours("1", dallasTitle), ours("2", dallasTitle), ours("3", dallasTitle), ours("4", "Monkey D Luffy ST10-006 1st Anniversary PSA 10")], target);
  assert.deepEqual(tally, { agree: 3, disagree: 1 });
  assert.equal(confirmed(tally), false, "3 of 4 is under 80%");
  assert.equal(contradicted(tally), true);
  assert.equal(confirmed({ agree: 33, disagree: 1 }), true, "the live Dallas check");
  assert.equal(contradicted({ agree: 1, disagree: 0 }), false, "too few shared sales says nothing");

  // Alt's flag on the same eBay sale carries over to our copy (live: 1st Edition Charizard PSA 10, 14 Dec 2026).
  const zardTarget = { game: "pokemon", name: "Charizard", number: "4", printedTotal: 102, variantTags: ["1st-edition"], language: "english", currency: "USD" };
  const zardAlt = { assetId: "x", name: "1999 Pokemon Base Set 1st Edition Holo Charizard #4", url: null };
  const unpaidEbay = { itemId: "820363767469", title: "1999 Pokemon Base Set Charizard 1st Edition Holo 4/102 PSA 10 Cert 27539908", url: "https://www.ebay.com/itm/820363767469", endedAt: "2026-11-16", soldPrice: 12000, soldCurrency: "USD" };
  assert.equal(judge(zardTarget, unpaidEbay).used, true, "the title alone passes");
  const unpaidAlt = altSaleToRow({ id: "a", soldDate: "2026-11-16", price: 12000, venue: "eBay", saleType: "best_offer", grader: "PSA", grade: "10", url: "https://www.ebay.com/itm/820363767469", skippedReason: "NOT_PAID" }, zardAlt);
  const flagged = mergeAlt([unpaidEbay], [unpaidAlt]);
  assert.equal(flagged.length, 1);
  assert.match(judge(zardTarget, flagged[0]).reason, /didn't pay/);
  const listingOnly = altSaleToRow({ id: "b", soldDate: "2026-11-16", price: 12000, venue: "eBay", saleType: "best_offer", grader: "PSA", grade: "10", url: "https://www.ebay.com/itm/820363767469", skippedReason: "LISTING_PRICE" }, zardAlt);
  assert.equal(judge(zardTarget, mergeAlt([{ ...unpaidEbay, bestOfferPaid: true }], [listingOnly])[0]).used, true, "a Best Offer price we found beats Alt's 'listing price only'");

  // Fakes outnumbering real sales: centre on auction-house sales.
  const { dropPriceOutliers, bucketByGrade: buckets } = await import("../lib/tcgGrading/listings.ts");
  const sale = (price, venue) => ({ title: "x", url: "u", soldDate: "2026-11-01", price, grade: { company: "PSA", grade: 10, label: "PSA 10" }, cert: null, imageUrl: null, bestOffer: false, used: true, reason: "matches", ...(venue ? { source: "Alt", venue } : {}) });
  const zard = [sale(1385274, "Alt"), sale(1380000, "PWCC Premier Auctions"), sale(1098000, "Alt"), sale(990000, "PWCC Premier Auctions"), sale(990000, "Alt"),
    sale(17000, "eBay"), sale(4950, "eBay"), sale(2500), sale(1000), sale(1000), sale(750.2), sale(199)];
  const kept = dropPriceOutliers(zard).filter((v) => v.used).map((v) => v.price);
  assert.deepEqual(kept, [1385274, 1380000, 1098000, 990000, 990000]);
  assert.equal(buckets(dropPriceOutliers(zard))[0].median, 1098000);
  assert.match(dropPriceOutliers(zard)[5].reason, /auction-house/);
  // Without 3 auction-house sales, the old rule (median of all) is unchanged.
  assert.deepEqual(dropPriceOutliers([sale(100), sale(110), sale(120), sale(900, "Goldin Auctions")]).filter((v) => v.used).map((v) => v.price), [100, 110, 120]);
}
console.log("Alt sales pass.");

// Your checks: the short entry kept per account.
{
  const { historyEntry } = await import("../lib/history.ts");
  const result = {
    card: { game: "onepiece", id: "ST10-006", name: "Monkey.D.Luffy", number: "ST10-006", setName: "ST10", rarity: null, image: "card.png", versions: [] },
    version: { key: "ST10-006|dallas", label: "One Piece Day Dallas", rawMarketUsd: null, variantTags: [], image: "dallas.png" },
    language: "english", market: "us", currency: "USD",
    buckets: [
      { label: "PSA 9", company: "PSA", grade: 9, count: 16, median: 300 },
      { label: "BGS 10 Black Label", company: "BGS", grade: 10, count: 1, median: 9000 },
      { label: "PSA 10", company: "PSA", grade: 10, count: 60, median: 1114 },
      { label: "BGS 10", company: "BGS", grade: 10, count: 13, median: 2000 },
      { label: "CGC 8", company: "CGC", grade: 8, count: 2, median: 90 },
    ],
    raw: { median: 120, check: { ok: true, why: null } },
  };
  const entry = historyEntry(result, "abc", "2026-12-22T10:00:00.000Z");
  assert.deepEqual(entry.top.map((t) => t.label), ["PSA 10", "BGS 10", "PSA 9"]);
  assert.equal(entry.image, "dallas.png");
  assert.equal(entry.rawMedian, 120);
  assert.equal(historyEntry({ ...result, raw: { median: 5, check: { ok: false, why: "x" } } }, "b", "t").rawMedian, null);
  // Favourites: never pushed out, kept when the card is checked again, and safe from "Clear all".
  const h = await import("../lib/history.ts");
  const { FAVOURITE_MAX } = await import("../lib/plans.ts");
  const price = (key) => h.recordHistory("fav_1", { ...result, version: { ...result.version, key } });
  const list = () => h.readHistory("fav_1");
  await price("keep");
  assert.equal(await h.setFavourite("fav_1", (await list())[0].id, true), "ok");
  for (let i = 0; i < h.HISTORY_MAX + 5; i += 1) await price(`v${i}`);
  let saved = await list();
  assert.deepEqual([saved.length, saved.at(-1).versionKey, saved.at(-1).star], [h.HISTORY_MAX + 1, "keep", true]);
  assert.equal(h.latest(saved, 10).length, 11, "a free account sees its last 10 and any favourites");
  await price("keep");
  saved = await list();
  assert.deepEqual([saved.length, saved[0].versionKey, saved[0].star], [h.HISTORY_MAX + 1, "keep", true]);
  assert.equal(await h.setFavourite("fav_1", "nope", true), "gone");
  for (const e of saved.slice(1, FAVOURITE_MAX)) assert.equal(await h.setFavourite("fav_1", e.id, true), "ok");
  assert.equal(await h.setFavourite("fav_1", saved[FAVOURITE_MAX].id, true), "full");
  assert.equal(await h.setFavourite("fav_1", saved[1].id, false), "ok");
  await h.clearHistory("fav_1");
  saved = await list();
  assert.ok(saved.length === FAVOURITE_MAX - 1 && saved.every((e) => e.star));
  console.log("Your checks and favourites pass.");
}

// "X or better" only when every grade from the top down to X makes money.
{
  const b = (company, grade, median) => ({ label: `${company} ${grade}`, company, grade, count: 5, median, low: median, high: median, latest: null, recentCount: 5, recentMedian: median });
  const noOdds = { rawCost: 20, sellFeePct: 13, gradingCost: { PSA: 25 } };
  // Dragonite-like: a 10 and a lucky PSA 1 make money, the 9-2 don't.
  const gap = adviseOn([b("PSA", 10, 14400), b("PSA", 9, 40), b("PSA", 8, 30), b("PSA", 1, 400)], noOdds);
  assert.equal(gap.headline.action, "Grade with PSA only if it can get a 10");
  assert.doesNotMatch(gap.verdict, /\b1 or better/);
  const all = adviseOn([b("PSA", 10, 1000), b("PSA", 9, 500), b("PSA", 3, 200), b("PSA", 1, 100)], noOdds);
  assert.equal(all.headline.action, "Grade with PSA: every grade with sales beats selling raw");
  const mid = adviseOn([b("PSA", 10, 1000), b("PSA", 9, 500), b("PSA", 8, 100), b("PSA", 7, 30)], noOdds);
  assert.equal(mid.headline.action, "Grade with PSA if it can get an 8 or better");
  console.log("Grade-ladder wording passes.");
}

// ---- One Piece versions sharing an image id (optcgapi rows, 24 Dec 2026) ----
{
  const { groupOnePiece, resolveVersion, targetFor, versionSearchTerms } = await import("../lib/tcgGrading/cards.ts");
  const { variantTagsIn } = await import("../lib/tcgGrading/listings.ts");
  const card = (card_set_id, card_name, card_image_id, market_price, set_name = "The Dominance of God", endpoint = "sets") =>
    ({ card_set_id, card_name, card_image_id, market_price, set_name, endpoint, rarity: "SR", card_image: `${card_name}.jpg` });
  const robinRows = [
    card("OP18-031", "Nico Robin", "OP18-031", 1.51),
    card("OP18-031", "Nico Robin (Alternate Art)", "OP18-031_p1", 27.92),
    card("OP18-031", "Nico Robin (Manga)", "OP18-031", 1051.45),
  ];
  const [robin] = groupOnePiece(robinRows);
  assert.deepEqual(robin.versions.map((v) => [v.label, v.rawMarketUsd]), [["Base", 1.51], ["Alternate Art", 27.92], ["Manga", 1051.45]]);
  assert.deepEqual(robin.versions.map((v) => v.key), ["OP18-031|OP18-031", "OP18-031|OP18-031_p1", "OP18-031|OP18-031~Manga"]);
  // A name search may return only the Manga row; it must not take the base card's key.
  assert.equal(groupOnePiece([robinRows[2]])[0].versions[0].key, "OP18-031|OP18-031~Manga");

  // Real sold titles, 24 Dec 2026.
  const pick = (result, label) => targetFor({ card: result, version: result.versions.find((v) => v.label === label) }, "english");
  const used = (result, label, title, price = 2500) => judgeListing(pick(result, label), row(title, price)).used;
  for (const title of [
    "One Piece CCG Nico Robin OP18-031 SR Foil Manga OP18 EN Beckett BGS Pristine 10",
    "ONE PIECE 2026 OP18 Manga Alternate Art Nico Robin OP18-031 EN PSA 10",
    "Nico Robin OP18-031 Manga Rare Alt Art English PSA 10",
  ]) {
    assert.equal(used(robin, "Manga", title), true, title);
    assert.equal(used(robin, "Base", title), false, title);
    assert.equal(used(robin, "Alternate Art", title), false, title);
  }
  assert.equal(used(robin, "Manga", "PSA 10 Nico Robin SR-SP OP18-031 Manga DOMINANCE OF GOD ONE PIECE Card Japanese"), false);
  assert.equal(used(robin, "Manga", "One Piece TCG English Nico Robin Manga OP18-031 - PSA 10 CONTENDER"), false);

  // The super alt art is its own tier, not an ordinary alt art.
  const [gunko] = groupOnePiece([
    card("OP18-065", "Saint Gunko (065)", "OP18-065", 0.41),
    card("OP18-065", "Saint Gunko (065) (Alternate Art)", "OP18-065_p1", 16.08),
    card("OP18-065", "Saint Gunko (065) (Holy Knights of God Super-Alt Art)", "OP18-065", 2451.68),
  ]);
  const superTitle = "PSA 10 Saint Gunko OP18-065 SR EN Super Alt Art Crew Dominance of God One Piece";
  assert.equal(used(gunko, "Holy Knights of God Super-Alt Art", superTitle), true);
  assert.equal(used(gunko, "Alternate Art", superTitle), false);
  assert.ok(versionSearchTerms(gunko.versions[2], "english")[0].includes('"super parallel"'));
  assert.deepEqual(variantTagsIn("onepiece", "Sugar (Super Rare Alternate Art)"), ["alt-art"]);

  // Words our tags don't know must be in the title, and rule the sale out of the base card.
  const [nami] = groupOnePiece([card("EB05-055", "Nami (055)", "EB05-055", 2.26), card("EB05-055", "Nami (055) (Kentaro Yabuki)", "EB05-055", 37.04)]);
  assert.equal(used(nami, "Kentaro Yabuki", "Nami EB05-055 Kentaro Yabuki PSA 10 English", 60), true);
  assert.equal(used(nami, "Kentaro Yabuki", "Nami EB05-055 PSA 10 English", 60), false);
  assert.equal(used(nami, "Base", "Nami EB05-055 Kentaro Yabuki PSA 10 English", 60), false);
  assert.equal(used(nami, "Base", "Nami EB05-055 PSA 10 English", 60), true);

  // Listed premium-first: the plain card is still the base. Nothing to tell apart: left out.
  const [linlin] = groupOnePiece([card("ST34-004", "Charlotte Linlin (SP)", "ST34-004", 44.98), card("ST34-004", "Charlotte Linlin", "ST34-004", 8.4)]);
  assert.deepEqual([linlin.image, linlin.versions[0].label, linlin.versions[0].key], ["Charlotte Linlin.jpg", "Base", "ST34-004|ST34-004"]);
  const [peter] = groupOnePiece([
    card("OP13-084", "St. Shepherd Ju Peter", "OP13-084", 0.22), card("OP13-084", "St. Shepherd Ju Peter (Alternate Art)", "OP13-084_p1", 12.06), card("OP13-084", "St. Shepherd Ju Peter (Parallel)", "OP13-084", 297.59),
  ]);
  assert.deepEqual(peter.versions.map((v) => v.label), ["Base", "Alternate Art"]);

  // The new key resolves, and a key saved before the change still opens.
  const realFetch = globalThis.fetch;
  const manga = card("OP01-120", "Shanks (Manga)", "OP01-120_p2", 1500, "Romance Dawn");
  globalThis.fetch = async (url) => Response.json(String(url).includes("/sets/card/OP18-031") ? robinRows : String(url).includes("/sets/card/OP01-120") ? [manga] : []);
  try {
    assert.equal((await resolveVersion("onepiece", "OP18-031|OP18-031~Manga"))?.version.label, "Manga");
    assert.equal((await resolveVersion("onepiece", "OP18-031|OP18-031"))?.version.label, "Base");
    assert.equal((await resolveVersion("onepiece", "OP01-120|OP01-120_p2"))?.version.label, "Manga");
  } finally { globalThis.fetch = realFetch; }
}
console.log("One Piece versions sharing an image id pass.");

// ---- A pricier version sold without naming it (Saint Gunko OP18-065, 24 Dec 2026) ----
{
  const { groupOnePiece, targetFor } = await import("../lib/tcgGrading/cards.ts");
  const card = (card_name, card_image_id, market_price, card_set_id = "OP18-065") =>
    ({ card_set_id, card_name, card_image_id, market_price, set_name: "The Dominance of God", endpoint: "sets", rarity: "SR", card_image: null });
  const [gunko] = groupOnePiece([
    card("Saint Gunko (065)", "OP18-065", 0.41),
    card("Saint Gunko (065) (Alternate Art)", "OP18-065_p1", 16.08),
    card("Saint Gunko (065) (Holy Knights of God Super-Alt Art)", "OP18-065", 2451.68),
  ]);
  const judge = (index, title, price, extra) => judgeListing(targetFor({ card: gunko, version: gunko.versions[index] }, "english"), row(title, price, extra));
  // Real sold titles and prices.
  const bgs = judge(0, "SAINT GUNKO ONE PIECE OP18-065 THE DOMINANCE OF GOD 2026 ENGLISH SR 2026 BGS 10", 4067.56);
  assert.equal(bgs.used, false);
  assert.match(bgs.reason, /far too high for this version; likely a pricier version \(such as Holy Knights/);
  assert.equal(judge(1, "Bandai One Piece Card Game OP18-065 Saint Gunko Alt Art Holo EN PSA 10", 5500).used, false);
  assert.equal(judge(1, "Bandai One Piece CCG Saint Gunko OP18-065 SR Alt Art PSA 9 2026", 1925).used, false);
  assert.equal(judge(2, "PSA 10 Saint Gunko OP18-065 SR EN Super Alt Art Crew Dominance of God One Piece", 3600).used, true);
  // Ordinary slab prices stay, including a cheap card worth far more in a slab.
  assert.equal(judge(0, "Saint Gunko OP18-065 PSA 10 English", 45).used, true);
  assert.equal(judge(1, "Saint Gunko OP18-065 Alt Art PSA 10 English", 180).used, true);
  // Alt's record gets the same check.
  assert.equal(judge(0, "Saint Gunko", 4067.56, { source: "alt", altGrader: "BGS", altGrade: "10" }).used, false);
  // A version we can't offer still protects the others.
  const [peter] = groupOnePiece([
    card("St. Shepherd Ju Peter", "OP13-084", 0.22, "OP13-084"), card("St. Shepherd Ju Peter (Alternate Art)", "OP13-084_p1", 12.06, "OP13-084"), card("St. Shepherd Ju Peter (Parallel)", "OP13-084", 297.59, "OP13-084"),
  ]);
  assert.deepEqual(peter.versions[1].pricier, [{ label: "Parallel", rawUsd: 297.59 }]);
}
console.log("Pricier-version check passes.");

// ---- ACE the grading company, not Portgas D. Ace (sold titles, 24 Dec 2026) ----
{
  const ace = { game: "onepiece", name: "Portgas.D.Ace", number: "OP02-013", variantTags: ["alt-art"], language: "english" };
  const verdict = judgeListing(ace, row("PSA 10 Portgas D Ace OP02-013 Alternate Art One Piece Paramount War 2023 English", 100));
  assert.deepEqual([verdict.used, verdict.grade?.label], [true, "PSA 10"]);
  assert.equal(judgeListing({ ...ace, variantTags: ["manga", "prb"] }, row("PORTGAS D. ACE BGS 10 PRISTINE 2024 ONE PIECE PREMIUM BOOSTER #OP02-013 MANGA ART SR", 1789.15)).grade?.label, "BGS 10");
  assert.equal(parseGrade("Portgas D. Ace OP02-013 One Piece"), null);
  assert.equal(judgeListing(ace, row("Portgas D. Ace OP02-013 Alternate Art English NM", 38), "raw").used, true);
  // ACE slabs are still read, for Ace too.
  for (const title of ["Umbreon VMAX 215/203 ACE 10", "Umbreon VMAX 215/203 ACE Gem Mint 10", "Umbreon VMAX 215/203 Gem Mint 10 ACE", "Portgas D. Ace OP02-013 ACE 10"]) {
    assert.equal(parseGrade(title)?.label, "ACE 10", title);
  }
  assert.equal(parseGrade("Charizard 4/102 PSA 9 crossover from ACE 10"), null);
}
console.log("ACE grading vs Portgas D. Ace passes.");

// ---- Pictures for versions the source mixes up (24 Dec 2026) ----
{
  const { groupOnePiece, withOwnPictures } = await import("../lib/tcgGrading/cards.ts");
  const { sameSet, versionPicture } = await import("../lib/tcgGrading/onePieceImages.ts");
  const card = (card_name, card_image_id) => ({ card_set_id: "OP18-031", card_name, card_image_id, market_price: 1, set_name: "The Dominance of God", endpoint: "sets", rarity: "SR", card_image: "source.jpg" });
  const rows = [card("Nico Robin", "OP18-031"), card("Nico Robin (Alternate Art)", "OP18-031_p1"), card("Nico Robin (Manga)", "OP18-031")];
  assert.equal(sameSet("OP15-EB04: Adventure on Kami's Island", "Adventure on Kamis Island"), true);
  assert.equal(sameSet("ST-24: Starter Deck 24 GREEN Jewelry Bonney", "Starter Deck 24: GREEN Jewelry Bonney"), true);
  assert.equal(sameSet("OP18: The Dominance of God Release Event Cards", "The Dominance of God"), false);

  // tcgcsv down: the base keeps its picture, the Manga gets none rather than the base card's.
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new Error("offline"); };
    assert.deepEqual(groupOnePiece(await withOwnPictures(rows))[0].versions.map((v) => v.image), ["source.jpg", "source.jpg", ""]);
    // Real tcgcsv products, trimmed.
    const product = (productId, name) => ({ productId, name, imageCount: 1, extendedData: [{ name: "Number", value: "OP18-031" }] });
    globalThis.fetch = async (url) => Response.json({ results: String(url).endsWith("/groups")
      ? [{ groupId: 1, name: "OP18: The Dominance of God" }, { groupId: 2, name: "OP18: The Dominance of God Release Event Cards" }]
      : [product(712892, "Nico Robin"), product(712893, "Nico Robin (Manga)"), product(735273, "Nico Robin (Alternate Art)")] });
    const url = (id) => `https://tcgplayer-cdn.tcgplayer.com/product/${id}_400w.jpg`;
    assert.deepEqual(groupOnePiece(await withOwnPictures(rows))[0].versions.map((v) => v.image), [url(712892), "source.jpg", url(712893)]);
    assert.equal((await withOwnPictures([rows[2]]))[0].card_image, url(712893), "Manga alone in a name search");
    assert.equal(await versionPicture("OP18-031", "Nico Robin (SP)", "The Dominance of God"), null);
  } finally { globalThis.fetch = realFetch; }
}
console.log("One Piece version pictures pass.");

// ---- The mascot always matches the verdict ----
{
  const { DOG_POSES, verdictPose } = await import("../lib/dogArt.ts");
  assert.deepEqual([412, -21, 0, null].map(verdictPose), ["grade", "raw", "raw", "unsure"]);
  for (const [name, { art }] of Object.entries(DOG_POSES)) assert.ok(!/undefined|NaN/.test(art), `${name} artwork is complete`);
}
console.log("Mascot poses pass.");

// Card matching, from the 10-card live check (26 Dec 2026). Most titles are real sold listings.
{
  const { judgeListing, dropFarBelowRaw, mentionsCardNumber, placingIn, variantTagsIn } = await import("../lib/tcgGrading/listings.ts");
  const { parsePromoSearch, soldSearchKeyword, targetFor } = await import("../lib/tcgGrading/cards.ts");
  const row = (title, soldPrice = 100) => ({ title, soldPrice, soldCurrency: "USD", url: "https://www.ebay.com/itm/1", endedAt: "2026-12-01" });
  const ok = (target, title, price) => judgeListing(target, row(title, price)).used;
  const promoCard = (name, number) => ({ game: "pokemon", id: "x", name, number, setName: "SVP Black Star Promos", rarity: null, image: null, versions: [] });
  const plainVersion = { key: "x|holofoil", label: "Holo", rawMarketUsd: 15, variantTags: [] };
  const zardPromo = targetFor({ card: promoCard("Charizard ex", "SVP 056"), version: plainVersion }, "english");
  assert.equal(ok(zardPromo, "Pokemon 2023 Black Star Promos #056 Charizard ex CGC MINT 9 Premium Collection"), true);
  assert.equal(ok(zardPromo, "Charizard ex SVP056 PSA 10"), true);
  assert.equal(ok(zardPromo, "Charizard ex 056/165 PSA 10"), false);
  assert.equal(ok(zardPromo, "Charizard ex SVP 074 PSA 10"), false);
  assert.equal(ok(zardPromo, "Charizard ex #056 PSA 10"), false, "a bare number needs a promo word");
  assert.equal(ok(zardPromo, "Charizard EX XY Black Star Promo #056 PSA 10"), false, "another era's promo");
  const seven = targetFor({ card: promoCard("Pikachu", "SVP 007"), version: plainVersion }, "english");
  assert.equal(mentionsCardNumber(seven, "Pikachu Promo PSA 7"), false, "a grade is not a card number");
  assert.equal(mentionsCardNumber(seven, "Pikachu Promo #007 PSA 10"), true);
  const hatCard = promoCard("Pikachu with Grey Felt Hat", "SVP 085");
  const hat = targetFor({ card: hatCard, version: plainVersion }, "english");
  assert.equal(ok(hat, "2023 PIKACHU/GREY FELT HAT #085 Pokemon X Van Gogh PSA 9"), true);
  assert.ok(soldSearchKeyword({ card: hatCard, version: plainVersion }).startsWith("Pikachu Grey Felt Hat (085,SVP085)"));
  assert.deepEqual(parsePromoSearch("Charizard ex SVP056"), { setId: "svp", number: "056", rest: "Charizard ex" });
  assert.equal(parsePromoSearch("charizard 4/102"), null);

  const master = { game: "pokemon", name: "Umbreon", number: "059", printedTotal: 131, variantTags: ["master-ball"], language: "english" };
  assert.equal(ok(master, "2025 Pokemon Umbreon 059/131 Prismatic Evolutions Master Ball Rev Holo PSA 10"), true);
  assert.equal(ok({ ...master, variantTags: ["reverse-holo"] }, "2025 Pokemon Umbreon 059/131 Prismatic Evolutions Master Ball Rev Holo PSA 10"), false);
  assert.equal(ok({ ...master, variantTags: [] }, "Umbreon 59/131 Prismatic Evolutions PSA 10"), true, "Prismatic Evolutions is not a reprint");
  assert.deepEqual(variantTagsIn("pokemon", "Charizard 11/108 Evolutions"), ["reprint"]);
  assert.deepEqual(variantTagsIn("pokemon", "Dark Charizard 4/82 Team Rocket Holo"), []);
  assert.deepEqual(variantTagsIn("pokemon", "Charizard V 079/073 Champion's Path"), []);

  const roger = { game: "onepiece", name: "Gol.D.Roger", number: "OP09-118", variantTags: ["manga"], language: "english", rarity: "SEC", rawUsd: 5500 };
  const rogerGold = { ...roger, looseTags: ["foil-variant"] };
  const gold = "Gol D Roger OP09-118 Gold Manga Alternate Art PSA 10 Gem Mint 2024 One Piece EN";
  assert.equal(ok(roger, gold.replace("Gol D Roger", "Gol.D.Roger"), 15500), false, "gold is another version unless the card has none");
  assert.equal(ok(rogerGold, gold, 15500), true);
  const judged = [[gold, 15500], ["Gol.D.Roger OP09-118 Manga Rare PSA 10", 150], ["Gol.D.Roger OP09-118 Manga PSA 5", 900]].map(([t, p]) => judgeListing(rogerGold, row(t, p)));
  assert.deepEqual(dropFarBelowRaw(judged, 5500).map((v) => v.used), [true, false, true], "only a cheap 9 or 10 is dropped");
  assert.equal(dropFarBelowRaw(judged, null), judged);

  assert.equal(placingIn("Offline Regional Finalist PSA 10"), "Finalist");
  assert.equal(placingIn("World Championship"), null);
  const regional = (placing) => ({ game: "onepiece", name: "Monkey.D.Luffy", number: "P-041", variantTags: ["promo"], language: "english", placing });
  const finalist = "2024 One Piece Offline Regional Monkey D. Luffy Promo Finalist #P-041 PSA 10";
  assert.equal(ok(regional("Finalist"), finalist), true);
  assert.equal(ok(regional("Winner"), finalist), false);
  assert.equal(ok(regional("Participant"), finalist), false);
  assert.equal(ok(regional("Finalist"), finalist.replace("Finalist ", "")), false);
  assert.equal(ok(regional("Participant"), finalist.replace("Finalist ", "")), true);
  console.log("Promo numbers, ball foils, prize levels and far-too-cheap slabs pass.");
}

// PSA records and raw sales that were wrong for a real 38-card collection (28 Dec 2026).
{
  const { choosePsaCard } = await import("../lib/tcgGrading/population.ts");
  const { judgeListing } = await import("../lib/tcgGrading/listings.ts");
  const card = (name, number, setName) => ({ game: "pokemon", id: "x", name, number, setName, rarity: null, image: null, versions: [] });
  const version = (label, variantTags = []) => ({ key: "x|y", label, rawMarketUsd: null, variantTags });
  const psa = (spec_id, subject, set, number, variety = null) => ({ spec_id, subject, set, number, variety });
  const pick = (list, c, v) => choosePsaCard(list, c, v, "english")?.spec_id ?? null;
  const mewtwo = [psa(1, "Mewtwo-Holo", "Pokemon Game Base II", "010"), psa(2, "Mewtwo-Holo", "Pokemon Game", "010"), psa(3, "Mewtwo-Holo", "Pokemon Game", "010", "1st Edition"), psa(4, "Mewtwo-Holo", "Pokemon Game", "010", "1999-2000 Copyright"), psa(5, "Mewtwo-Holo", "Pokemon Game", "010", "Shadowless")];
  assert.equal(pick(mewtwo, card("Mewtwo", "10/102", "Base Set"), version("Unlimited Holo")), 2);
  assert.equal(pick(mewtwo, card("Mewtwo", "10/102", "Base Set"), version("1st Edition", ["1st-edition"])), 3);
  assert.equal(pick(mewtwo.slice(0, 1), card("Mewtwo", "10/102", "Base Set"), version("Unlimited Holo")), null);
  const arcanine = [psa(1, "Arcanine-Reverse Foil", "Pokemon Aquapolis", "002"), psa(2, "Arcanine", "Pokemon Aquapolis", "002"), psa(3, "Arcanine-Holo", "Pokemon Aquapolis", "0H2")];
  assert.equal(pick(arcanine, card("Arcanine", "2/147", "Aquapolis"), version("Normal")), 2);
  const blastoise = [psa(1, "Dark Blastoise-Holo", "Pokemon Legendary Collection", "004"), psa(2, "Dark Blastoise", "Pokemon Legendary Collection", "004")];
  assert.equal(pick(blastoise, card("Dark Blastoise", "4/110", "Legendary Collection"), version("Holo")), 1);
  const evo = [psa(1, "Charizard-Holo", "Pokemon XY Evolutions", "011", "Prerelease"), psa(2, "Charizard-Holo", "Pokemon XY Evolutions", "011"), psa(3, "Charizard-Reverse Foil", "Pokemon XY Evolutions", "011")];
  assert.equal(pick(evo, card("Charizard", "11/108", "Evolutions"), version("Holo", ["reprint"])), 2);
  assert.equal(pick([psa(1, "Gallade 4 LV.X-Holo", "Pokemon Platinum Rising Rivals", "106")], card("Gallade E4 LV.X", "106/111", "Rising Rivals"), version("Holo")), 1);

  const raw = (target, title) => judgeListing({ game: "pokemon", language: "english", printedTotal: 110, ...target }, { title, soldPrice: 150, soldCurrency: "USD", url: "https://www.ebay.com/itm/1", endedAt: "2026-12-01" }, "raw").used;
  const geodude = { name: "Geodude", number: "77", variantTags: ["reverse-holo"] };
  assert.equal(raw(geodude, "Geodude Legendary Collection Reverse Holo 77/110 Pokemon English Vintage"), true);
  assert.equal(raw(geodude, "Geodude 77/110 Reverse Holo Pokemon card collection"), false);
  const { referenceLooksWrong } = await import("../lib/tcgGrading/listings.ts");
  assert.equal(referenceLooksWrong(60, 40, 400, true), true);
  assert.equal(referenceLooksWrong(60, 40, 400, false), false, "modern cards keep the reference");
  assert.equal(referenceLooksWrong(20, 40, 400, true), false, "a twentieth of the price is fakes");
  assert.equal(referenceLooksWrong(200, 40, 2000, true), false, "expensive cards keep the reference");
  assert.equal(referenceLooksWrong(60, 5, 400, true), false, "too few sales to outvote it");
  const holo = { name: "Dark Blastoise", number: "4", variantTags: [], holo: true };
  assert.equal(raw(holo, "Dark Blastoise 4/110 Legendary Collection Holo Rare"), true);
  assert.equal(raw(holo, "Dark Blastoise 4/110 Legendary Collection Non-Holo"), false);
  console.log("PSA records and Legendary Collection raw sales pass.");
}

// Importing a list: reading it, choosing versions, and the verdict.
{
  const { parseText, parsePasted, parseCsv, parseFile, undoDate, csvCell, IMPORT_MAX_LINES } = await import("../lib/importList.ts");
  const { pickVersion, nameScore } = await import("../lib/tcgGrading/importMatch.ts");
  const { importVerdict } = await import("../lib/importVerdict.ts");
  const texts = (list) => list.lines.map((l) => l.text);

  const pasted = parseText("PHOTO 1 (14:41, Garchomp) - £964\n1  Garchomp C LV.X DP46 - £30\n6-7 Mewtwo, Base Set 10/102 x3 - £20 each\n10 Charizard V SWSH050, sealed (2nd) - £1,214\nTotal £2,836");
  assert.deepEqual(texts(pasted), ["Garchomp C LV.X DP46", "Mewtwo, Base Set 10/102", "Charizard V SWSH050, sealed (2nd)"]);
  assert.deepEqual(pasted.lines.map((l) => [l.quantity, l.yourPrice]), [[1, "£30"], [3, "£20"], [1, "£1,214"]]);
  assert.deepEqual(texts(parseText("4/102 Charizard\n4 Charizard Base Set\nKingdra ex 92/97")), ["4/102 Charizard", "4 Charizard Base Set", "Kingdra ex 92/97"], "a card number isn't a list number");
  assert.equal(parseText("Charizard 4/102 PSA 9").lines[0].skip, "Already graded");
  assert.equal(parseText("Portgas D. Ace 2 OP02-013").lines[0].skip, null);
  const long = parseText(Array.from({ length: IMPORT_MAX_LINES + 3 }, (_, i) => `Pikachu ${i + 1}/200`).join("\n"));
  assert.deepEqual([long.lines.length, long.dropped], [IMPORT_MAX_LINES, 3]);

  const csv = parseCsv('\uFEFFProduct Name,Set,Card Number,Variance,Grade,Quantity,Market Price\r\n"Lapras, Holo",Fossil,Oct-62,Unlimited,Ungraded,2,8.50\r\nLugia,Neo Genesis,9/111,,PSA 8,1,1500\r\n');
  assert.equal(csv.lines[0].text, "Lapras, Holo 10/62 Fossil Unlimited");
  assert.deepEqual([csv.lines[0].quantity, csv.lines[0].yourPrice, csv.lines[0].skip, csv.lines[1].skip], [2, "8.50", null, "Already graded"]);
  assert.deepEqual(texts(parseCsv("Name;Number\nCrobat;147/144")), ["Crobat 147/144"]);
  assert.deepEqual(texts(parsePasted("Name\tNumber\nCrobat\t147/144\nMew\t8/102")), ["Crobat 147/144", "Mew 8/102"]);
  assert.deepEqual([undoDate("22920"), undoDate("Oct-62"), undoDate("OP05-119"), undoDate("12345")], ["10/62", "10/62", "OP05-119", "12345"]);
  await assert.rejects(parseFile("cards.xls", new ArrayBuffer(8)), /old \.xls/);
  await assert.rejects(parseFile("cards.xlsx", new Uint8Array([80, 75, 3, 4]).buffer), /couldn't be read/);
  assert.deepEqual([csvCell("=HYPERLINK(1)"), csvCell('a "b", c'), csvCell(null), csvCell(-5)], ["'=HYPERLINK(1)", '"a ""b"", c"', "", "-5"]);

  const v = (label, variantTags = []) => ({ key: label, label, rawMarketUsd: null, variantTags });
  const card = (name, versions, game = "pokemon") => ({ game, id: "x", name, number: "1", setName: "Set", rarity: null, image: null, versions });
  const pick = (c, text) => { const p = pickVersion(c, text); return [p.version.label, p.sure]; };
  const crobat = card("Crobat", [v("Holo"), v("Reverse Holo", ["reverse-holo"])]);
  assert.deepEqual(pick(crobat, "Crobat reverse"), ["Reverse Holo", true]);
  assert.deepEqual(pick(crobat, "Crobat holo"), ["Holo", true]);
  assert.deepEqual(pick(crobat, "Crobat"), ["Holo", false], "an unsaid version is never certain");
  const lugia = card("Lugia", [v("1st Edition Holo", ["1st-edition"]), v("Unlimited Holo")]);
  assert.deepEqual(pick(lugia, "Lugia holo"), ["Unlimited Holo", false]);
  assert.deepEqual(pick(lugia, "Lugia 1st edition"), ["1st Edition Holo", true]);
  assert.deepEqual(pick(lugia, "Lugia unlimited"), ["Unlimited Holo", true]);
  assert.deepEqual(pick(card("Mew", [v("Holo")]), "Mew reverse holo"), ["Holo", false], "a version we don't list needs checking");
  assert.ok(nameScore("Dark Blastoise", new Set(["dark", "blastoise"])) > nameScore("Blastoise", new Set(["dark", "blastoise"])));
  assert.equal(nameScore("Lugia", new Set(["mew"])), null);

  const bucket = (grade, median, count = 10) => ({ label: `PSA ${grade}`, company: "PSA", grade, count, median, low: median, high: median, latest: null, recentCount: 0, recentMedian: null });
  const odds = { 10: 30, 9: 45, 8: 20, 7: 5 };
  assert.equal(importVerdict([bucket(10, 1000), bucket(9, 400), bucket(8, 200), bucket(7, 100)], 50, odds, 13, null, 1).label, "Grade");
  assert.equal(importVerdict([bucket(10, 60), bucket(9, 40), bucket(8, 30), bucket(7, 20)], 30, odds, 13, null, 1).label, "Sell raw");
  assert.equal(importVerdict([], 30, odds, 13, null, 1).label, "Not enough data");
  console.log("Importing a list passes.");
}

{
  const { stillFresh, priceAge, oldest } = await import("../lib/priceAge.ts");
  const now = new Date(2026, 11, 28, 9, 0);
  const ago = (hours) => new Date(now.getTime() - hours * 3_600_000).toISOString();
  assert.equal(stillFresh({ rows: [1], fetchedAt: ago(71) }, now.getTime()), true);
  assert.equal(stillFresh({ rows: [1], fetchedAt: ago(73) }, now.getTime()), false);
  assert.equal(stillFresh({ rows: [], fetchedAt: ago(11) }, now.getTime()), true);
  assert.equal(stillFresh({ rows: [], fetchedAt: ago(13) }, now.getTime()), false, "an empty search is retried sooner");
  assert.equal(priceAge(ago(2), now), "today");
  assert.equal(priceAge(ago(10), now), "yesterday", "last night is yesterday");
  assert.equal(priceAge(ago(50), now), "2 days ago");
  assert.equal(priceAge(ago(24 * 14), now), "14 Dec 2026");
  assert.equal(oldest([ago(1), ago(30), ago(5)]), ago(30));
  console.log("Price age passes.");
}

// ---- Free tier, plans and packs ----
{
  const free = await import("../lib/freeTier.ts");
  const { DailyLimitError: Limit } = await import("../lib/dailyLimit.ts");
  const { updateJson, readJson } = await import("../lib/store.ts");
  // Monday 00:00 UK time, winter and summer, and either side of it.
  assert.equal(free.weekStart(new Date("2026-12-28T00:00:00Z")).toISOString(), "2026-12-28T00:00:00.000Z");
  assert.equal(free.weekStart(new Date("2026-12-27T23:59:00Z")).toISOString(), "2026-12-21T00:00:00.000Z");
  assert.equal(free.weekStart(new Date("2027-07-04T22:59:00Z")).toISOString(), "2027-06-27T23:00:00.000Z");
  assert.equal(free.weekStart(new Date("2027-07-04T23:00:00Z")).toISOString(), "2027-07-04T23:00:00.000Z");
  assert.equal(free.weekStart(new Date("2027-03-28T12:00:00Z")).toISOString(), "2027-03-22T00:00:00.000Z", "the week the clocks go forward");
  assert.equal(free.weekStart(new Date("2027-10-31T12:00:00Z")).toISOString(), "2027-10-24T23:00:00.000Z", "the week they go back");
  assert.equal(free.freeShare(26), 6);

  assert.equal(await free.freeTierOn(), false, "off until switched on");
  await free.setFreeTier(true);
  assert.equal(await free.freeTierOn(), true);
  await free.setFreeTier(false);
  assert.equal(await free.freeTierOn(), false);

  const acc = await import("../lib/account.ts");
  await free.setFreeTier(true);
  /** One charge for these cards; each card is its own search. */
  const check = (user, cards, now, limit = 100) => acc.chargeAccount(user, Object.fromEntries(cards.map((c) => [c, c])), now, limit);
  const take = (user, cards, now, limit) => check(user, cards, now, limit).take(cards);
  const freeLeft = async (user, now) => (await acc.readAllowance(user, now)).free;

  const wed = new Date("2027-01-06T12:00:00Z");
  const left = (now = wed) => freeLeft("free_1", now);
  assert.equal(await left(), 5);
  assert.deepEqual(await take("free_1", ["a"], wed), { capped: true });
  assert.equal(await left(), 4);
  await take("free_1", ["a"], new Date("2027-01-08T12:00:00Z"));
  assert.equal(await left(), 4, "the same card again within 3 days is free");
  // Graded and ungraded searches for one card are one check.
  const failed = acc.chargeAccount("free_1", { b: "b", "b raw": "b" }, wed, 100);
  await failed.take(["b", "b raw"]);
  assert.equal(await left(), 3);
  await failed.giveBack();
  assert.equal(await left(), 4, "a failed search gives the check back");
  // Ten at once: only the four that are left go through.
  const rush = await Promise.allSettled([..."bcdefghijk"].map((c) => take("free_1", [c], wed)));
  assert.equal(rush.filter((r) => r.status === "fulfilled").length, 4);
  assert.ok(rush.filter((r) => r.status === "rejected").every((r) => r.reason instanceof Limit && /5 more free checks on Monday/.test(r.reason.message)));
  assert.equal(await left(), 0);
  assert.equal(await left(new Date("2027-01-10T23:59:00Z")), 0);
  assert.equal(await left(new Date("2027-01-11T00:00:00Z")), 5, "back to 5 on Monday, nothing carried over");
  assert.equal(await freeLeft("free_2", wed), 5, "other accounts aren't affected");

  // The shared daily amount: refused without using a check.
  const thu = new Date("2027-01-14T12:00:00Z");
  await take("free_3", ["a"], thu, 2);
  await assert.rejects(take("free_5", ["a"], thu, 2), /across the site/);
  assert.equal(await freeLeft("free_5", thu), 5);

  for (let i = 0; i < acc.FREE_POPULATION; i += 1) await acc.takePopulation("free_6", thu);
  await assert.rejects(acc.takePopulation("free_6", thu), /gem rate for 10 new cards a week/);
  assert.equal(await freeLeft("free_6", thu), 5);

  // ---- Plans and packs ----
  const { leftText, resetText, checksLeft } = await import("../lib/plans.ts");
  const iso = (d) => d.toISOString().slice(0, 10);
  const many = (n, tag) => Array.from({ length: n }, (_, i) => `${tag}${i}`);
  assert.equal(iso(acc.addMonths(new Date("2027-01-31T10:00:00Z"), 1)), "2027-02-28");
  assert.equal(iso(acc.addMonths(new Date("2028-02-29T10:00:00Z"), 12)), "2029-02-28");
  // Begun on the 31st: short months don't move the day for good.
  assert.deepEqual(Object.values(acc.planMonth("2027-01-31T10:00:00Z", new Date("2027-03-01T00:00:00Z"))).map(iso), ["2027-02-28", "2027-03-31"]);
  assert.deepEqual(Object.values(acc.planMonth("2027-01-31T10:00:00Z", new Date("2027-03-31T10:00:00Z"))).map(iso), ["2027-03-31", "2027-04-30"]);
  assert.deepEqual(Object.values(acc.planMonth("2027-01-31T10:00:00Z", new Date("2027-01-31T10:00:00Z"))).map(iso), ["2027-01-31", "2027-02-28"]);

  const feb = new Date("2027-02-03T12:00:00Z");
  const of = (user, now) => acc.readAllowance(user, now);
  await acc.setPlan("pro_1", "pro", new Date("2027-04-03T12:00:00Z"), feb);
  let a = await of("pro_1", feb);
  assert.deepEqual([a.paid, a.free, a.plan.left, iso(new Date(a.plan.resets)), a.plan.endsBefore], [true, null, 150, "2027-03-03", false]);
  assert.deepEqual(await take("pro_1", many(149, "p"), feb, 2), { capped: false }, "paid checks aren't held to the site's day");
  await assert.rejects(take("pro_1", ["x", "y"], feb), /needs 2 checks and you have 1 left.*150 more on 3 Mar 2027.*Nothing was used/);
  a = await of("pro_1", feb);
  assert.equal(leftText(a), "1 Pro check left");
  assert.equal(resetText(a), "Pro resets to 150 on 3 Mar 2027.");
  // Moving up mid-month keeps the month and what's been used.
  await acc.setPlan("pro_1", "grader", new Date("2027-04-03T12:00:00Z"), new Date("2027-02-10T12:00:00Z"));
  a = await of("pro_1", new Date("2027-02-10T12:00:00Z"));
  assert.deepEqual([a.plan.left, iso(new Date(a.plan.resets))], [351, "2027-03-03"]);
  a = await of("pro_1", new Date("2027-03-03T12:00:00Z"));
  assert.deepEqual([a.plan.left, a.plan.endsBefore], [500, true], "a new month, nothing carried over");
  a = await of("pro_1", new Date("2027-04-03T12:00:00Z"));
  assert.deepEqual([a.paid, a.plan, a.free], [false, null, 5], "back to the free tier when it ends");

  // Packs: used after the plan, soonest to run out first, added once per payment.
  await acc.addPack("pack_1", "old", feb);
  await acc.addPack("pack_1", "new", new Date("2027-03-01T12:00:00Z"));
  await acc.addPack("pack_1", "new", new Date("2027-03-01T12:00:00Z"));
  const mar = new Date("2027-03-02T12:00:00Z");
  a = await of("pack_1", mar);
  assert.deepEqual([a.free, a.pack.left, iso(new Date(a.pack.expires)), checksLeft(a)], [5, 100, "2028-02-03", 105]);
  assert.equal(leftText(a), "5 free checks + 100 pack checks left");
  const mixed = check("pack_1", many(57, "k"), mar);
  assert.deepEqual(await mixed.take(many(57, "k")), { capped: false });
  const used = async () => (await acc.readAccount("pack_1", mar)).packs.map((p) => p.used);
  assert.deepEqual(await used(), [50, 2], "5 free, then the older pack, then the newer");
  await mixed.giveBack();
  assert.deepEqual([await used(), await freeLeft("pack_1", mar), (await free.readShare(mar)).checks], [[0, 0], 5, 0], "all of it comes back");
  // No free room on the site today: the pack is used instead.
  await take("free_7", ["z"], mar, 4);
  await take("pack_1", ["q"], mar, 4);
  assert.deepEqual([await used(), await freeLeft("pack_1", mar)], [[1, 0], 5]);
  a = await of("pack_1", new Date("2028-02-04T12:00:00Z"));
  assert.equal(a.pack.left, 50, "the older pack has run out");
  await acc.removePack("pack_1", "new", mar);
  assert.equal((await of("pack_1", mar)).pack.left, 49);

  // The last pack check keeps the tools open for a few days, with the free tier off.
  await free.setFreeTier(false);
  await acc.addPack("pack_2", "one", mar);
  const twenty = await Promise.allSettled(Array.from({ length: 12 }, (_, i) => take("pack_2", many(5, `r${i}-`), mar)));
  assert.equal(twenty.filter((r) => r.status === "fulfilled").length, 10, "a rush can't overspend a pack");
  a = await of("pack_2", mar);
  assert.deepEqual([a.paid, a.pack, leftText(a), resetText(a)], [true, null, "No checks left", ""]);
  await assert.rejects(take("pack_2", ["more"], mar), /used all your pack checks\. Cards under/);
  assert.equal((await of("pack_2", new Date("2027-03-06T12:00:00Z"))).paid, false);

  await updateJson("test/update.json", () => ({ n: 1 }));
  await updateJson("test/update.json", () => null);
  assert.deepEqual(await readJson("test/update.json"), { n: 1 }, "null leaves it alone");
  console.log("Free tier, plans and packs pass.");
}
