import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appearsInSource, validateExtractedPayload } from "../modules/scout/extract-ai.ts";
import { fetchWithRetryAndCache } from "../modules/scout/fetch-cache.ts";

test("rejects extracted records whose name does not appear in source text", () => {
  const sourceText = "1. Kakatiya Solar Works, Hanamkonda, Warangal 506001, info@kakatiyasolar.in";
  assert.equal(appearsInSource("Kakatiya Solar Works", sourceText), true);
  assert.equal(appearsInSource("Invented Solar Corp", sourceText), false);

  const { valid, rejected } = validateExtractedPayload(
    {
      records: [
        { name: "Kakatiya Solar Works", district: "Warangal", pin: "506001", domain: "kakatiyasolar.in" },
        { name: "Invented Solar Corp", district: "Warangal", pin: "506001" },
      ],
    },
    sourceText
  );
  assert.equal(valid.length, 1);
  assert.equal(rejected, 1);
  assert.equal(valid[0].name, "Kakatiya Solar Works");
});

test("fetchWithRetryAndCache retries twice and caches raw responses", async t => {
  const cacheDir = await mkdtemp(join(tmpdir(), "fetch-cache-"));
  t.after(() => rm(cacheDir, { recursive: true }));

  let calls = 0;
  const first = await fetchWithRetryAndCache("https://example.in/vendors", {
    retries: 2,
    delayMs: 1,
    cacheDir,
    send: async () => {
      calls++;
      if (calls < 3) throw new Error("Transient error");
      return new Response("OK_DATA", { status: 200 });
    },
  });
  assert.equal(first.text, "OK_DATA");
  assert.equal(first.fromCache, false);
  assert.equal(first.attempts, 3);

  const second = await fetchWithRetryAndCache("https://example.in/vendors", {
    cacheDir,
    send: async () => {
      throw new Error("Should not hit network when cached");
    },
  });
  assert.equal(second.text, "OK_DATA");
  assert.equal(second.fromCache, true);
});
