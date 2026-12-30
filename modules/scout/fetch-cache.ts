import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

export type FetchRetryOptions = {
  retries?: number;
  delayMs?: number;
  timeoutMs?: number;
  cacheDir?: string;
  cacheTtlMs?: number;
  send?: typeof fetch;
  init?: RequestInit;
};

/**
 * Fetch a public URL with timeout, polite delay, up to 2 retries, and local raw file caching.
 */
export async function fetchWithRetryAndCache(
  url: string,
  opts: FetchRetryOptions = {}
): Promise<{ text: string; fromCache: boolean; attempts: number }> {
  const retries = opts.retries ?? 2;
  const delayMs = opts.delayMs ?? 1000;
  const timeoutMs = opts.timeoutMs ?? 12000;
  const cacheTtlMs = opts.cacheTtlMs ?? 6 * 60 * 60 * 1000;
  const send = opts.send ?? fetch;

  const cacheKey = createHash("sha256")
    .update(url + (typeof opts.init?.body === "string" ? "|" + opts.init.body : ""))
    .digest("hex")
    .slice(0, 24);
  const cachePath = opts.cacheDir ? join(opts.cacheDir, `${cacheKey}.raw`) : undefined;

  if (cachePath) {
    try {
      const info = await stat(cachePath);
      if (Date.now() - info.mtimeMs < cacheTtlMs) {
        return { text: await readFile(cachePath, "utf8"), fromCache: true, attempts: 0 };
      }
    } catch {
      // Cache miss
    }
  }

  let lastError: unknown;
  for (let attempt = 1; attempt <= retries + 1; attempt++) {
    if (attempt > 1 && delayMs > 0) await wait(delayMs * (attempt - 1));
    try {
      const res = await send(url, {
        ...opts.init,
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (cachePath) {
        await mkdir(opts.cacheDir!, { recursive: true }).catch(() => {});
        await writeFile(cachePath, text, { mode: 0o600 }).catch(() => {});
      }
      return { text, fromCache: false, attempts: attempt };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Fetch failed");
}
