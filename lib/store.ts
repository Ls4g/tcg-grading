// Small JSON store. Vercel Blob when BLOB_READ_WRITE_TOKEN is set, otherwise
// memory (local dev without a store). Values are tiny JSON documents keyed by
// path, e.g. "sales/<hash>.json".

import { BlobNotFoundError, BlobPreconditionFailedError, get, head, put } from "@vercel/blob";

const memory = new Map<string, unknown>();

function hasBlob() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export function storeKind(): "blob" | "memory" {
  return hasBlob() ? "blob" : "memory";
}

export async function readJson<T>(key: string): Promise<T | null> {
  if (!hasBlob()) return (memory.get(key) as T | undefined) ?? null;
  const result = await get(key, { access: "private", useCache: false });
  if (!result || result.statusCode !== 200) return null;
  const text = await new Response(result.stream).text();
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
  if (!hasBlob()) {
    memory.set(key, value);
    return;
  }
  await put(key, JSON.stringify(value), {
    access: "private",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
  });
}

const UPDATE_TRIES = 8;

/**
 * Read, change, write, without losing anyone else's change made in between:
 * the write only goes through if the document is still the one that was read.
 * change() may run more than once; returning null leaves the document alone.
 * Throws rather than guessing when it can't be saved.
 */
export async function updateJson<T>(key: string, change: (saved: T | null) => T | null): Promise<void> {
  if (!hasBlob()) {
    const next = change((memory.get(key) as T | undefined) ?? null);
    if (next !== null) memory.set(key, next);
    return;
  }
  for (let attempt = 1; ; attempt += 1) {
    // The version is read before the contents: if they change in between, the write is refused.
    const version = await head(key).then((blob) => blob.etag, (error) => {
      if (error instanceof BlobNotFoundError) return null;
      throw error;
    });
    const saved = version === null ? null : await readJson<T>(key);
    // Never treat a document we failed to read as an empty one.
    if (version !== null && saved === null) throw new Error(`Couldn't read ${key}`);
    const next = change(saved);
    if (next === null) return;
    try {
      await put(key, JSON.stringify(next), {
        access: "private",
        contentType: "application/json",
        addRandomSuffix: false,
        // A new document: refused if someone else has just created it.
        ...(version === null ? { allowOverwrite: false } : { allowOverwrite: true, ifMatch: version }),
      });
      return;
    } catch (error) {
      const beaten = version === null || error instanceof BlobPreconditionFailedError;
      if (!beaten || attempt >= UPDATE_TRIES) throw error;
      await new Promise((resolve) => setTimeout(resolve, 40 * attempt + Math.random() * 80));
    }
  }
}

/** Stable, filesystem-safe key for a free-text string. */
export async function keyFor(prefix: string, text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  const hex = [...new Uint8Array(digest)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}/${hex}.json`;
}
