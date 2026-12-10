// Beta access: each tester gets a one-time code and redeems it on their
// account. Codes and members live in the JSON store; nothing here is secret
// beyond the codes themselves.

import { readJson, writeJson } from "./store.ts";

export type BetaCode = {
  code: string;
  note: string | null;
  createdAt: string;
  usedBy: string | null;
  usedEmail: string | null;
  usedAt: string | null;
  disabled: boolean;
};

const CODES_KEY = "beta/codes.json";
const memberKey = (userId: string) => `beta/members/${userId.replace(/[^\w-]/g, "")}.json`;
// No 0/O/1/I/L, so codes are easy to read out and type.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function normalizeCode(input: string) {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function formatCode(code: string) {
  return code.replace(/(.{4})(?=.)/g, "$1-");
}

export function newCode(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  return [...random(8)].map((b) => ALPHABET[b % ALPHABET.length]).join("");
}

export async function listCodes(): Promise<BetaCode[]> {
  return (await readJson<{ codes: BetaCode[] }>(CODES_KEY))?.codes ?? [];
}

async function saveCodes(codes: BetaCode[]) {
  await writeJson(CODES_KEY, { codes });
}

export async function createCodes(count: number, note: string | null): Promise<BetaCode[]> {
  const codes = await listCodes();
  const taken = new Set(codes.map((c) => c.code));
  const made: BetaCode[] = [];
  while (made.length < count) {
    const code = newCode();
    if (taken.has(code)) continue;
    taken.add(code);
    made.push({ code, note, createdAt: new Date().toISOString(), usedBy: null, usedEmail: null, usedAt: null, disabled: false });
  }
  await saveCodes([...codes, ...made]);
  return made;
}

export async function setCodeDisabled(code: string, disabled: boolean): Promise<boolean> {
  const codes = await listCodes();
  const found = codes.find((c) => c.code === normalizeCode(code));
  if (!found) return false;
  found.disabled = disabled;
  await saveCodes(codes);
  return true;
}

/** True when this account redeemed a code that is still switched on. */
export async function isMember(userId: string): Promise<boolean> {
  const member = await readJson<{ code: string }>(memberKey(userId));
  if (!member) return false;
  const code = (await listCodes()).find((c) => c.code === member.code);
  return Boolean(code && !code.disabled && code.usedBy === userId);
}

export class RedeemError extends Error {}

export async function redeemCode(userId: string, email: string | null, input: string): Promise<void> {
  const wanted = normalizeCode(input);
  const codes = await listCodes();
  const code = codes.find((c) => c.code === wanted);
  if (!code || code.disabled) throw new RedeemError("That code isn't valid. Check it and try again.");
  if (code.usedBy && code.usedBy !== userId) throw new RedeemError("That code has already been used on another account.");
  code.usedBy = userId;
  code.usedEmail = email;
  code.usedAt = code.usedAt ?? new Date().toISOString();
  await saveCodes(codes);
  await writeJson(memberKey(userId), { code: code.code, at: code.usedAt });
}
