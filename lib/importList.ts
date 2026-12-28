// Turns a pasted list, CSV or Excel sheet into one line of text per card.
// Matching the lines to real cards happens on the server (lib/tcgGrading/importMatch.ts).

export const IMPORT_MAX_LINES = 60;
/** Cards matched per request, so progress shows and one slow card can't time out the list. */
export const IMPORT_MATCH_CHUNK = 8;

export type ImportLine = {
  /** What to match: the line without its list number, quantity and price. */
  text: string;
  quantity: number;
  /** The price written next to the card, as typed. Shown beside ours, never used in the maths. */
  yourPrice: string | null;
  /** Why this line can't be priced, when that's already clear from the text. */
  skip: string | null;
};
export type ImportedList = { lines: ImportLine[]; dropped: number };

const CARD_NUMBER = /[a-z]{0,4}\d{1,3}[a-z]?\s*\/\s*[a-z]{0,4}\d{1,3}|\b(?:OP|ST|EB|PRB)\d{1,2}-\d{3}\b|\bP-\d{3}\b/i;
const HEADING = /^(?:photo|picture|page|binder|box|row|pile|folder|sub-?total|total|grand total)\b/i;
const LIST_NUMBER = /^\s*#?\d{1,3}(?:\s*[-–]\s*\d{1,3})?\s*[.):]?\s+(?=\S)/;
const PRICE = /\s*[-–—:|,]?\s*((?:[£$€]|\b(?:GBP|USD|EUR)\b)\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*(?:\.\d+)?\s?(?:[£€]|GBP\b|USD\b|EUR\b))\s*(?:each|ea\.?|per card)?\s*$/i;
const QUANTITY = /(?:^|\s)(?:[x×](\d{1,2})|(\d{1,2})[x×])(?=[\s,;)]|$)/;
const GRADED = /\b(?:PSA|CGC|BGS|SGC|ACE|TAG)\s*(?:10|[1-9](?:\.5)?)\b/;

function toLine(raw: string): ImportLine {
  let text = raw;
  let yourPrice: string | null = null;
  const price = PRICE.exec(text);
  if (price) { yourPrice = price[1].trim(); text = text.slice(0, price.index); }
  let quantity = 1;
  const count = QUANTITY.exec(text);
  if (count) {
    quantity = Math.max(1, Number(count[1] ?? count[2]));
    text = `${text.slice(0, count.index)} ${text.slice(count.index + count[0].length)}`;
  }
  text = text.replace(/\s+/g, " ").replace(/^[\s,;|•*–—-]+|[\s,;|–—-]+$/g, "").slice(0, 160);
  return { text, quantity, yourPrice, skip: GRADED.test(text) ? "Already graded" : null };
}

/** One card per line, however the list is numbered or priced. */
export function parseText(text: string): ImportedList {
  const all = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const cards = all.filter((l) => /\p{L}|\d\s*\/\s*\d/u.test(l) && !(HEADING.test(l) && !CARD_NUMBER.test(l)));
  // "4 Charizard" could be card number 4, so only strip a bare leading number when most lines have one.
  const numbered = cards.length > 1 && cards.filter((l) => LIST_NUMBER.test(l)).length >= cards.length * 0.6;
  const lines = cards.map((l) => {
    const rest = l.replace(LIST_NUMBER, "");
    const strip = rest !== l && (numbered || CARD_NUMBER.test(rest) || /^\s*#?\d{1,3}[.)]/.test(l));
    return toLine(strip ? rest : l);
  }).filter((l) => l.text.length > 1);
  return { lines: lines.slice(0, IMPORT_MAX_LINES), dropped: Math.max(0, lines.length - IMPORT_MAX_LINES) };
}

const COLUMNS: Array<[string, RegExp]> = [
  ["name", /^(?:name|card|card name|product|product name|title|pok[eé]mon|character)$/i],
  ["number", /^(?:number|no\.?|#|card number|card no\.?|card #|collector number|card id|id)$/i],
  ["set", /^(?:set|set name|expansion|series|edition name)$/i],
  ["version", /^(?:version|variant|variance|variation|finish|foil|printing|print|type|edition)$/i],
  ["game", /^(?:game|category|tcg|product line)$/i],
  ["language", /^(?:language|lang)$/i],
  ["grade", /^(?:grade|graded|grading|grade company)$/i],
  ["quantity", /^(?:quantity|qty|count|amount|copies|add to quantity|total quantity)$/i],
  ["price", /^(?:price|value|raw|raw price|raw value|ungraded|market price|my price|cost)\b/i],
];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Spreadsheets turn "10/62" into October 1962. Put the card number back. */
export function undoDate(value: string): string {
  const word = /^([a-z]{3})[a-z]*[-\s](\d{2}|\d{4})$/i.exec(value.trim());
  if (word && MONTHS.includes(word[1].toLowerCase())) return `${MONTHS.indexOf(word[1].toLowerCase()) + 1}/${word[2].slice(-2)}`;
  const serial = /^\d{5}$/.test(value.trim()) ? new Date(Date.UTC(1899, 11, 30) + Number(value) * 86_400_000) : null;
  if (serial?.getUTCDate() === 1) return `${serial.getUTCMonth() + 1}/${String(serial.getUTCFullYear()).slice(-2)}`;
  return value;
}

/** Rows from a CSV or sheet. Uses the header row when there is one, else joins the cells. */
export function parseRows(rows: string[][]): ImportedList {
  const filled = rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
  let columns: Record<string, number> = {};
  const header = filled.slice(0, 5).findIndex((row) => {
    const found: Record<string, number> = {};
    row.forEach((cell, i) => { const hit = COLUMNS.find(([key, p]) => !(key in found) && p.test(cell)); if (hit) found[hit[0]] = i; });
    if (!("name" in found) || (Object.keys(found).length < 2 && row.filter(Boolean).length > 1)) return false;
    columns = found;
    return true;
  });
  if (header === -1) return parseText(filled.map((r) => r.filter(Boolean).join(" ")).join("\n"));
  const lines: ImportLine[] = [];
  for (const row of filled.slice(header + 1)) {
    const cell = (key: string) => (key in columns ? row[columns[key]] ?? "" : "");
    if (!cell("name") && !cell("number")) continue;
    if (HEADING.test(cell("name")) && !cell("number")) continue;
    const number = undoDate(cell("number"));
    const name = cell("name");
    const line = toLine([name, name.toLowerCase().includes(number.toLowerCase()) ? "" : number, cell("set"), cell("version"), cell("language"), /one\s*piece/i.test(cell("game")) ? "One Piece" : ""].filter(Boolean).join(" "));
    const quantity = Math.floor(Number(cell("quantity")));
    if (/\d/.test(cell("grade"))) line.skip = "Already graded";
    lines.push({ ...line, quantity: quantity > 0 ? Math.min(quantity, 99) : line.quantity, yourPrice: cell("price") || line.yourPrice });
  }
  return { lines: lines.slice(0, IMPORT_MAX_LINES), dropped: Math.max(0, lines.length - IMPORT_MAX_LINES) };
}

export function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const body = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < body.length; i += 1) {
    const c = body[i];
    if (quoted) {
      if (c === '"' && body[i + 1] === '"') { cell += '"'; i += 1; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === delimiter) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** A CSV file: comma, semicolon (European Excel) or tab, whichever its first line uses most. */
export function parseCsv(text: string): ImportedList {
  const first = text.split("\n", 1)[0];
  const delimiter = [",", ";", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  return parseRows(parseDelimited(text, delimiter));
}

/** The paste box: cells copied out of a spreadsheet arrive tab-separated; anything else is plain lines. */
export function parsePasted(text: string): ImportedList {
  if (text.split(/\r?\n/).filter((l) => l.includes("\t")).length > 1) return parseRows(parseDelimited(text, "\t"));
  const first = text.trim().split("\n", 1)[0].split(",").map((c) => c.trim());
  const header = first.length > 1 && first.every((c) => COLUMNS.some(([, p]) => p.test(c)));
  return header ? parseCsv(text.trim()) : parseText(text);
}

// ---------- Excel ----------
// An .xlsx is a zip of XML files. Only cell text from the first sheet is needed,
// so this reads it with the browser's own unzip rather than a large library.

const MAX_XML_BYTES = 20_000_000;

async function unzip(buffer: ArrayBuffer): Promise<(name: string) => Promise<string | null>> {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error("not a zip");
  const files = new Map<string, { at: number; size: number; method: number }>();
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n -= 1) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error("bad zip");
    const nameLength = view.getUint16(at + 28, true);
    files.set(new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength)), {
      at: view.getUint32(at + 42, true), size: view.getUint32(at + 20, true), method: view.getUint16(at + 10, true),
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return async (name) => {
    const file = files.get(name);
    if (!file) return null;
    const start = file.at + 30 + view.getUint16(file.at + 26, true) + view.getUint16(file.at + 28, true);
    const data = new Uint8Array(buffer, start, file.size);
    if (file.method === 0) return new TextDecoder().decode(data);
    const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    const decoder = new TextDecoder();
    let out = "", bytes = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return out + decoder.decode();
      bytes += value.byteLength;
      if (bytes > MAX_XML_BYTES) { await reader.cancel(); throw new Error("too big"); }
      out += decoder.decode(value, { stream: true });
    }
  };
}

const unescapeXml = (s: string) => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(lt|gt|quot|apos|amp));/gi, (_, dec, hex, name) =>
  name ? { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" }[String(name).toLowerCase()]! : String.fromCodePoint(dec ? Number(dec) : parseInt(hex, 16)));
/** The text of a cell, leaving out phonetic guides (<rPh>) Japanese Excel adds. */
const textOf = (xml: string) => [...xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, "").matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => unescapeXml(m[1])).join("");

export async function readXlsx(buffer: ArrayBuffer): Promise<string[][]> {
  const open = await unzip(buffer);
  const book = (await open("xl/workbook.xml")) ?? "";
  const links = (await open("xl/_rels/workbook.xml.rels")) ?? "";
  const firstId = /<(?:\w+:)?sheet\s[^>]*?r:id="([^"]+)"/.exec(book)?.[1];
  const link = [...links.matchAll(/<Relationship\s[^>]*>/g)].map((m) => m[0]).find((r) => r.includes(`Id="${firstId}"`));
  const target = /Target="([^"]+)"/.exec(link ?? "")?.[1] ?? "worksheets/sheet1.xml";
  const sheet = await open(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
  if (!sheet) throw new Error("no sheet");
  const shared = [...((await open("xl/sharedStrings.xml")) ?? "").matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => textOf(m[1]));
  const rows: string[][] = [];
  for (const row of sheet.matchAll(/<(?:\w+:)?row\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
    const cells: string[] = [];
    for (const cell of (row[1] ?? "").matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const letters = /\br="([A-Z]+)\d+"/.exec(cell[1])?.[1];
      const column = letters ? [...letters].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : cells.length;
      if (column > 200) continue;
      const type = /\bt="(\w+)"/.exec(cell[1])?.[1];
      const value = /<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/.exec(cell[2] ?? "")?.[1] ?? "";
      while (cells.length < column) cells.push("");
      cells[column] = type === "s" ? shared[Number(value)] ?? "" : type === "inlineStr" ? textOf(cell[2] ?? "") : type === "e" ? "" : unescapeXml(value);
    }
    rows.push(cells);
    if (rows.length > 2000) break;
  }
  return rows;
}

export async function parseFile(name: string, buffer: ArrayBuffer): Promise<ImportedList> {
  if (/\.xls$/i.test(name)) throw new Error("That's the old .xls format. In Excel, choose Save As and pick .xlsx or CSV, then upload it again.");
  const zipped = new Uint8Array(buffer.slice(0, 2)).join() === "80,75";
  if (!zipped && !/\.(?:csv|tsv|txt)$/i.test(name)) throw new Error("Upload a .csv or .xlsx file, or paste your list instead.");
  if (!zipped) return parseCsv(new TextDecoder().decode(buffer));
  try {
    return parseRows(await readXlsx(buffer));
  } catch {
    throw new Error("That Excel file couldn't be read. Save it as a CSV and upload that, or copy the cells and paste them.");
  }
}

/** A CSV cell. Text starting with = + - @ would run as a formula in Excel, so it's defused. */
export function csvCell(value: string | number | null): string {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
