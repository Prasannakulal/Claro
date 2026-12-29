# Claro Engineer Network — 1-Page AI Report

## 1. Hand-Check Accuracy
- **Sample size:** **27** model outputs across **15** distinct prompts (Scout planning, Analyst next-check prioritization, and bilingual Campaign generation), logged in `data/runs.jsonl`.
- **Result:** **26 / 27 correct (96.3% accuracy)**, with **0** unmetered calls.
- **Note on the 1 flagged item (`v1-groq-7`):** Prompt `"Find 8 solar installers in Mumbai"` returned `"Unsupported request"` (correctly declining an out-of-scope district), which was marked `Incorrect` in the hand check (with note `"correct"`). Even including that item, accuracy is **96.3%**.

| Model | Calls | Input Tokens | Output Tokens | Estimated Spend (USD) |
| :--- | ---: | ---: | ---: | ---: |
| `openai/gpt-oss-20b` (Groq primary) | 47 | 17,668 | 12,761 | \$0.00760 |
| `gemini-helium` (Gemini fallback) | 13 | 2,775 | 335 | \$0.00668 |
| **Total (App + Evaluation)** | **60** | **20,443** | **13,096** | **\$0.01427** |

## 2. Worst Mistake & Safeguard
- **Highest-risk failure mode:** An AI planner substituting or guessing a district not present in the user's request (for example, turning `"Find solar installers near me"` into `"Hyderabad"`), or an LLM extracting a business name/claim not actually present in the source document.
- **Impact if unguarded:** Operations teams would receive leads from the wrong district or unverified/hallucinated records, violating the **"no invented records"** rule.
- **Code safeguards implemented:**
  - `mentionsDistrict()` in `modules/ai/planner.ts` verifies the planned district explicitly appears in the user's goal before any search runs.
  - `appearsInSource()` in `modules/scout/extract-ai.ts` and `verifySnippet()` in `modules/analyst/verify.ts` reject any extracted record or claim whose name/snippet does not appear verbatim in the source text.

## 3. Cost per Verified Lead
- **Operating AI spend (excluding evaluation batch):** **\$0.00594** across **31** app model responses.
- **Eligible strong-evidence leads in active campaign scope:** **3** verified suppliers.
- **Estimated operating cost per verified lead:** **\$0.00198** (`$0.00593685 / 3`, roughly ₹0.17 per verified lead).
- **Total recorded AI spend (app + evaluation):** **\$0.01427**.

## 4. One Decision Kept Away from the AI
- **Final Supplier Scoring, Budget Caps & Campaign Approval:**
  - The AI **never** assigns trust scores, **never** approves a supplier, **never** overrides the **₹1,000/engineer** or **₹50,000 total** budget caps, and **never** sends a campaign.
  - Deterministic TypeScript rules (`modules/analyst/score.ts`, `modules/analyst/decisions.ts`, `modules/campaign/rules.ts`) compute scores, enforce caps and `STOP` opt-outs, and require explicit human approval in Analyst and Campaign before any invite link is created.
