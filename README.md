# Engineer Network

Local Scout prototype. Use Node 24 (`nvm use`), then `npm ci` on a fresh checkout.
Run `npm run dev` and open http://127.0.0.1:3000. Local development uses a loopback-only preview. Keep it off public networks.

## Debug the Scout

1. Obtain the [TGREDCO supplier PDF](https://tgredco.telangana.gov.in/Updates_2026/List_of_Empanelled_Suppliers_2026.pdf) manually where permitted. Only use this directory with this parser because evidence links refer to it.
2. Run `npm run scout -- /path/to/directory.pdf`. The CLI reports page, candidate, duplicate and issue counts. Check data/results.json locally and refresh the page. A failed import leaves the previous result intact.
3. Run `npm test` for isolated parser checks, `npm run check` for types and `npm run build` for Next.js.

| File | Responsibility |
| --- | --- |
| modules/scout/pdf.ts | Convert PDF bytes into numbered text pages |
| modules/scout/tgredco.ts | Extract names, TSRE IDs and location clues, flag conflicts and merge repeated IDs |
| scripts/scout.ts | Run ingestion without the web app or external services |
| modules/scout/review.ts | Read the latest import or parse an optional local source excerpt |
| app/page.tsx | Filter candidates and open supporting pages |

The optional local data/excerpt.json contains contact-redacted text from pages 1–2. Data files stay out of Git. Delete local data 30 days after review. A fresh checkout starts empty.

This is a discovery tool. The parser assumes registration-first text order, does not OCR scanned pages and cannot establish district, current eligibility or installer capability. Check the original pages. The PDF parser runs without model calls. No outreach is connected.

## Website evidence and local storage

Run `npm run sites -- --excerpts` to replay the local website text excerpts, replace the SQLite supplier snapshot and append the two checks to the history. The dashboard reads the latest checks from data/checks.json. Rerun after importing another PDF. The optional data/more.json adds selected business facts from directory pages 3–9. All local datasets, including data/site-excerpts.json and data/scout.sqlite, are intentionally excluded from Git.

For a fresh checkout import the directory first. After confirming the sites permit automated access, run `npm run sites -- --live` to request approved pages for up to 16 configured suppliers for matching registrations. This mode uses fixed targets, does not follow redirects and skips restricted or inaccessible robots policies. A failed request is logged and the next company is still checked. Review the per-company output for failures.

- modules/scout/website.ts extracts text using parse5 without executing JavaScript.
- modules/analyst/evidence.ts compares legal names and looks for explicit installation wording. A missing name is inconclusive. The website check requires identity and installation wording on the same page to record a combined signal.
- modules/scout/research.ts checks approved pages sequentially for each supplier. A fresh PDF lets Scout compare the PIN, plot and business domain in memory. Only signal labels and sources are saved. Leadership mentions guide review and never establish identity. A complete outage preserves prior checks.
- To add a source, confirm ownership and access terms, then add its HTTPS URL under the registration in modules/scout/website.ts. For a reviewed comparison, add findings with source and detail in the private research record. Include each source in urls. Check the full company name and service scope separately. Update checked after review. Installation claims do not establish crew availability or independent project verification.
- scripts/check-sites.ts runs the checks and writes local storage. SQLite is for local debugging only. Hosted builds use the Supabase adapter. Open-web discovery remains limited.

## Groq with Gemini fallback

Set GROQ_API_KEY in .env.local and optionally GEMINI_API_KEY for backup. Restart Next.js. Submit a goal such as “Find 10 solar installers in Hyderabad”. Scout, Analyst, campaign generation, feedback and npm run check:ai use Groq first. Only missing or invalid credentials, network failures, timeouts, rate limits and provider outages trigger Gemini. An unsupported goal, validation failure or storage error ends the request without a second model call. Keep goals free of personal information.

1. app/Goal.tsx submits a same-origin local POST to /api/scout.
2. modules/ai/planner.ts sends the instruction, goal and tool schema, then validates one search_directory call. Provider-specific request and response formats stay here.
3. modules/ai/scout.ts filters by exact location clue, giving earlier positions to name and service mentions. It never promotes a record to verified. Check the parsed district and count against the goal.
4. data/runs.jsonl records local runs without raw goals or keys. Dollar estimates apply standard text rates to reported input and output tokens. Caching, free allowances and actual billing may differ. Check provider invoices before reporting cost.

The default search uses imported records and runs a bounded discovery pass for additional suppliers in the requested district. Reimport the directory to populate businessDomain on older snapshots. Only the hostname is retained from a business email. Shared mail providers are excluded. No key is needed for domain-based discovery.

- modules/scout/enrich.ts tries up to the requested count in four concurrent checks, starting with unchecked records. Attempts are cached for 24 hours. The default pass has a 14-second budget. The refresh checkbox retries cached candidates and increases the discovery budget to 30 seconds. Results are ranked after discovery, so some checked suppliers may fall outside the final shortlist.
- modules/scout/discovery.ts checks the company homepage and up to three same-site information links. The research log keeps page URLs and signals. Name and service words must appear on the same page for installation keyword credit. A PIN is only counted on a page matching the name. Website mentions alone cannot approve suppliers.
- Optionally set BRAVE_SEARCH_API_KEY on the server for name search. When the business domain is missing but a directory PIN exists, up to four searches per pass send the business name and district to Brave. Search charges depend on the provider plan and are separate from model usage. A candidate website needs a matching name and PIN on the same page. No model generates URLs.
- modules/scout/public-page.ts connects only to validated public IPv4 addresses over HTTPS with no redirects. Restricted robots policies, inaccessible sites and inconclusive evidence leave suppliers unconfirmed. A discovery attempt is never an approval.
 Production requires a configured HTTPS origin and verified reviewer account. Run npm test for offline provider contract checks.

## Optional source refresh

Review source terms before enabling the checkbox. The LLM chooses a district and count. The server refreshes the fixed TGREDCO PDF and rechecks matching curated company pages and runs a discovery pass. It never fetches URLs supplied by the model. The dashboard and JSONL log distinguish live results from fallback. If the PDF is unreadable, below 50 rows, or loses over 20% of the previous total or requested district count, the previous directory is retained. This is a heuristic for partial downloads.

The web app uses data/results.json and data/checks.json. The separate SQLite debug snapshot is rebuilt by the sites CLI. Do not commit any of these files. PM Surya Ghar scheme rows without TSRE IDs are omitted and reported by page. Conflicting registrations appear in review but are excluded from automatic results. An address clue does not establish service area. The PDF remains a supplier directory, not a list of verified installers.

## Analyst

Open /analyst to inspect directory-to-website comparisons. Search by name or TSRE number to include directory-only records. Scout ranks by the same score. The score measures support for a supplier identity, location and claimed services. It cannot predict reliability or validate workmanship.

- modules/analyst/store.ts combines the current PDF with optional private data/research.json (an array of Research objects defined in score.ts) and website checks. The local research snapshot contains 16 curated website comparisons. It must be provisioned separately in private storage for a hosted review. A clean checkout never invents comparison data.
- modules/analyst/score.ts applies explicit weights. View the breakdown in the UI. A mismatched name or page prevents reuse of an outdated review. Resolve office discrepancies by checking the linked sources.
- modules/analyst/advisor.ts asks Gemini or Groq to prioritize an allowed next check for up to 25 rows. Only row indices and structured signals reach the model. The advisor cannot change scores or approve contacts. Invalid batches are rejected. The endpoint logs usage and decisions in data/runs.jsonl.
- Run npm test for rule and model contract tests. To exercise live planning, start Next.js, open /analyst and click Suggest next checks. Verify reviewer authentication and durable storage before sharing the deployment.

## Campaign review

Run Scout and select “Review this shortlist” to inspect the results in Analyst. Open a supplier, select Review evidence and record a decision with an HTTPS source and notes. Approval requires confirmation of legal identity, matching PINs and installation or EPC services. The server recalculates the score. Reviewer IDs, times and decisions are retained in the private research document. Local previews use a shared local-preview identity. Follow “Review campaign” to propose one seat per approved strong evidence match in that search. The server reads registration IDs from the completed search event and rechecks district, conflicts and current evidence. An empty shortlist stays empty. An unavailable search requires a new run. The default /campaign page resumes the saved campaign. Before any scoped campaign is saved the default page uses the full catalog.

Opening another search leaves the current campaign intact until you save or generate a replacement. The live refresh checks up to the requested number of configured sites in directory order, at most four hosts at once. A site check can raise a flag but cannot establish eligibility on its own. Installation evidence places a candidate in the training group, while solar EPC evidence places it in the handover group. The illustrated ₹500 and ₹800 benefits are suggestions. Only aggregate counts go to Gemini or Groq.

Generate a draft or save the starter. Edit the amounts and wording, preview both languages, then approve or reject. Review all claims manually. No messaging integration is active. modules/campaign/rules.ts validates one active campaign across both segments and generates the test disclaimer, amount and opt-out text. New drafts supersede approval. Local storage uses file locking. Hosted writes use database revision checks. Local preview has no authenticated reviewer identity and must stay private.

## Tester walkthrough and learning loop

Approve a saved campaign in preview mode. This creates up to five unguessable tester links, one per proposed seat. They are single-campaign demonstrations. Do not contact listed businesses. Share only with yourself and consenting testers after private hosting is available. Each link accepts one final signup or opt-out. The opened response is explicit. Pending links are unknown and never counted as ignored.

On the test page, select a district and skill, consent and join. The district leaderboard shows generated aliases and 10 demo points for signup. No personal contact details are required. Return to /campaign and reload, then request a suggested experiment. Only aggregate outcomes go to the selected model. Review the recommendation manually before editing. A rejection or replacement invalidates all previous links and clears their individual responses. Aggregate AI runs are stored in data/runs.jsonl. Keep the private test data local and remove it 30 days after review.

Run npm test for the isolated flow, including duplicate submission, consent enforcement, revocation, budget boundaries and model stubs. Model stubs are not live evaluation results.


## Hosted configuration

1. In a dedicated Supabase project enable the Data API and RLS, disable automatic grants and run supabase/migrations/001_claro.sql in the SQL Editor. The two tables allow only server-side service access. Do not expose the secret key in the frontend.
2. Create a confirmed reviewer account in Authentication → Users. Disable public signup. Set REVIEWER_IDS to the comma-separated Supabase user UUIDs allowed to review the app.
3. Set the variables in .env.example as private hosting environment variables. APP_ORIGIN is the exact HTTPS URL without a trailing slash. SUPABASE_URL is the project URL. Use the publishable and secret keys from the same project. Keep the local preview file limited to AI credentials.
4. Run npm run seed to verify private inputs locally. To import into the intended project, supply SUPABASE_URL and SUPABASE_SECRET_KEY in a separate ignored .env.hosted file and run node --env-file=.env.hosted scripts/seed.ts --apply. Only missing directory, research and checks datasets are created. The script never copies the PDF, campaign, tokens or logs.
5. Use Node 24 to build. Check that signed-out visits to /, /analyst and /campaign redirect to /login. Verify a reviewer can sign in and sign out. Tester links are restricted by invitation token and require active approval. Revoke by rejecting the campaign.
6. Delete project data and event logs 30 days after the review. The JSON document table and audit trail are for the assessment dataset. Move to indexed per-supplier records before scaling.

## Hand evaluation and model cost

Use the same environment for the evaluator and the app. With the current private dataset, `npm run evaluate -- --preview` shows pending cases without calling either model. Run `npm run evaluate` to collect real answers. This uses the configured API keys and can incur charges. A single queue prioritizes Groq and waits 6.5 seconds between cases. Gemini handles only availability failures after Groq retries. Each successful task and prompt pair is skipped on resume, regardless of provider. The evaluator stops at 25 saved outputs including historical answers. Prior model comparisons remain available for review. Fresh batches use additional supplier reviews to reach 25 distinct cases when evidence is available. Gemini evaluation requests can take up to 90 seconds per attempt. Timeouts, transient connection failures and HTTP 429, 502, 503 and 504 get up to two retries with increasing delays. A timed-out attempt may still be billed even if usage is unavailable. A Retry-After longer than two minutes pauses that provider. Rerun to resume missing cases. Avoid running two copies together. Keep the catalog and models unchanged during a batch. The evaluator never saves a campaign or contacts anyone.

Scout evaluation records the model decision before application safeguards. The app checks for an explicit district mention before using a plan, so a guessed location remains visible for grading without triggering a search.

Open /evaluation. Read each response, inspect the evidence for analyst recommendations and record a reason for every correct or incorrect decision. Aim to review the entire set, with at least 25 distinct answers. Each model response counts once, including a whole bilingual draft as one response. Rejected model responses remain visible. Failed connections have no output to review. The latest saved decision per answer determines accuracy. Pick the most consequential error from the incorrect decisions for the report. Explain its impact and the safeguard you used. Approval, eligibility and budget enforcement remain outside the model.

The dashboard totals recorded usage across the app, checks and evaluation in the active environment. It estimates operating cost per lead using app usage divided by the current unique strong evidence matches. Report that definition, any missing usage and any provider charges outside these logs. The two environments have separate histories. Local files stay under data/ and the hosted event log stays in Supabase.

## Search smoke test

1. Keep public refresh off. Submit “Find 10 solar installers in Hyderabad”. Verify the returned district and count against the saved directory. Open the shortlist in Analyst. Approve one supplier with verified evidence. Only approved strong matches in the shortlist should reach Campaign.
2. Try “Find solar installers near me”, “Find 60 solar installers in Hyderabad” and “Find 10 solar installers in Mumbai”. Each should give a correction without a model call or a new shortlist.
3. With no usable provider keys, the interface labels directory mode. It accepts simple English goals such as “Find 5 solar installers in Medchal-Malkajgiri” and defaults to 20 for a district alone. Additional filters require AI. Directory runs never count as AI answers. Manual evidence review and draft editing still work.
4. With configured keys, check Search details for the actual model. Groq is primary and Gemini is the fallback. Provider outages can fall back to simple directory searches. Rejected plans and storage failures cannot. Keep the directory-mode and AI test results separate.
