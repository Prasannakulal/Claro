import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDirectory } from "../modules/scout/tgredco.ts";
import {
  compareEvidence,
  extractClaimsWithAI,
  pickTopCandidates,
  rubricScore,
  verifySnippet,
} from "../modules/analyst/verify.ts";

test("picks richest candidates first for deep verification", () => {
  const rows = parseDirectory([
    {
      page: 1,
      text: "TSRE180001\nSparse Solar\nHyderabad\nTSRE180002\nRich Solar Pvt Ltd\nPlot 12, Madhapur, Hyderabad - 500081\ninfo@richsolar.in",
    },
  ]).candidates;
  const picked = pickTopCandidates(rows, 2);
  assert.equal(picked[0].registration, "TSRE180002");
});

test("rejects AI claim snippets not present in the source text", async () => {
  const sourceText = "Kakatiya Solar Works offers rooftop solar installation in Warangal 506001. Commissioned 250 kWp in 2025.";
  assert.equal(verifySnippet("rooftop solar installation in Warangal", sourceText), true);
  assert.equal(verifySnippet("completely invented snippet", sourceText), false);

  const res = await extractClaimsWithAI("groq", "test-key", "https://kakatiyasolar.in", sourceText, async () =>
    Response.json({
      choices: [
        {
          message: {
            tool_calls: [
              {
                function: {
                  name: "save_source_claims",
                  arguments: JSON.stringify({
                    name: { value: "Kakatiya Solar Works", snippet: "Kakatiya Solar Works offers" },
                    address: { value: "Fake Address", snippet: "999 Fake Street" },
                    services: { value: "rooftop solar installation", snippet: "rooftop solar installation in Warangal" },
                  }),
                },
              },
            ],
          },
        },
      ],
      usage: { prompt_tokens: 10, completion_tokens: 20 },
    })
  );

  assert.equal(res.claim.name?.value, "Kakatiya Solar Works");
  assert.equal(res.claim.services?.value, "rooftop solar installation");
  assert.equal(res.claim.address, undefined);
  assert.equal(res.rejectedSnippets, 1);
});

test("applies fixed 35/25/20/10/10 rubric and caps score on mismatches", () => {
  const c = parseDirectory([
    { page: 1, text: "TSRE180005\nAditi Solar Pvt. Ltd.\nHyderabad - 500090\ninfo@aditisolar.in" },
  ]).candidates[0];

  const fullComp = compareEvidence(
    c,
    [
      {
        source: "https://aditisolar.in",
        name: { value: "Aditi Solar Pvt. Ltd.", snippet: "Aditi Solar Pvt. Ltd." },
        address: { value: "Hyderabad 500090", snippet: "Hyderabad 500090" },
        services: { value: "rooftop solar installation", snippet: "rooftop solar installation" },
        activity: { value: "2025 kWp projects", snippet: "2025 kWp projects" },
      },
    ],
    { gstin: "36ABCDE1234F1Z5", legalName: "Aditi Solar Private Limited", active: true, recentReturns: true }
  );
  const full = rubricScore(fullComp);
  assert.equal(full.total, 100);
  assert.equal(full.status, "Strong evidence");

  const mismatchComp = compareEvidence(
    c,
    [
      {
        source: "https://aditisolar.in",
        name: { value: "Aditi Solar Pvt. Ltd.", snippet: "Aditi Solar Pvt. Ltd." },
        address: { value: "Hyderabad 500001", snippet: "Hyderabad 500001" },
        services: { value: "rooftop solar installation", snippet: "rooftop solar installation" },
      },
    ],
    { gstin: "36ABCDE1234F1Z5", legalName: "Aditi Solar Private Limited", active: true }
  );
  const flagged = rubricScore(mismatchComp);
  assert.equal(flagged.total, 49);
  assert.equal(flagged.status, "Needs review");
});
