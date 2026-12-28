# Claro Engineer Network

Local Scout prototype. Use Node 24 (`nvm use`), then `npm ci` on a fresh checkout.
Run `npm run dev` and open http://127.0.0.1:3000. Keep the preview local until authentication is implemented.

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

This is a discovery tool. The parser assumes registration-first text order, does not OCR scanned pages and cannot establish district, current eligibility or installer capability. Check the original pages. The full directory still needs testing. No outreach, AI model or database is connected.
