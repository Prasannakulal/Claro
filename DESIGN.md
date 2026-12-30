# Engineer Network product and design note

## Who uses it

An operations manager needs a shortlist of solar contractors and a campaign they can defend. The reviewer needs to know which source supports each claim, what remains uncertain and how much the offer could cost. A consenting tester needs a short mobile form, a clear opt-out and a way to see district benefits without publishing personal details.

## Scope and decisions

The assessment focuses on Hyderabad and Medchal–Malkajgiri. Additional districts such as Warangal can be searched, with varying coverage. “Near” means a district match in the address. When 19 suppliers match a request for 20, the product reports the shortfall. The reviewer must check service radius, crew availability and workmanship separately.

Scout automatically requests the TGREDCO PDF for a missing or stale Telangana directory or an empty district search. It checks additional sources when too few suppliers qualify. Up to three research rounds cover at most 50 candidates per run. Scout extracts names, registration IDs, source pages and business address clues. Website evidence can corroborate identity and installation claims. Secondary directory tables and OpenStreetMap can add leads. A map listing alone cannot establish that a company installs solar panels. Evidence can be absent or inconsistent. A conflict blocks approval until resolved.

## Architecture

```mermaid
flowchart TD
    A[Reviewer goal] --> B[Scout planner]
    B --> C[District and count validation]
    C --> D[Directory and website checks]
    D --> E[Deduplication and scoring]
    E --> F{Fresh strong matches?}
    F -->|No| G[Analyst review]
    G -->|Evidence confirmed| H[Draft preview]
    F -->|Yes| H
    H --> I[Edit, check rewards and approve]
    I --> J[Consenting testers]
    J --> K[Aggregate feedback and next experiment]
    E --> L[(Supabase records and events)]
    I --> L
    K --> L
```

One application coordinates bounded model calls. Groq plans a search, classifies selected service phrases, suggests checks, writes invitations and recommends a follow-up experiment. Gemini handles availability failures. Separate calls make it possible to retry one step, measure its cost and reject malformed output. Code controls source selection, identity checks, scoring, recipient eligibility, budget and approval. Only numbered service phrases matching a restricted vocabulary reach the classifier. The server rejects labels unsupported by the quote. The analyst receives structured signals and the campaign generator receives segment counts, previous offer values and aggregate outcomes.

Every draft includes installation training and an EPC handover kit. Training addresses commissioning skills. The kit helps contractors document responsibilities between teams. A segment may have zero recipients. The server checks the combined ₹50,000 cap and the ₹1,000 individual limit before approval. Approval creates test links only. No messages, payments or work assignments are sent.

## Measures and limitations

- Track approved suppliers per district, evidence conflicts and minutes from goal to reviewed draft. Check whether source links still support claims.
- Grade at least 25 model responses manually. Report correct answers divided by graded answers and disclose repeated prompts. Track recorded operating model cost per eligible supplier.
- Compare joins, explicit opt-outs and opened-only responses by segment. Pending links have unknown outcomes. Small tester samples can suggest an experiment but cannot establish a causal effect.

One active campaign keeps approval and revocation easy to inspect. Testers can withdraw consent to remove their signup and leaderboard entry. Saving a replacement revokes previous invitations and keeps aggregate outcomes for the next experiment. The assessment omits real outreach, payments, individual scraping and job scheduling. Delete private datasets, logs and tester records 30 days after review.

## Scaling to 100,000 profiles

Move document snapshots to indexed tables for suppliers, aliases, source observations, reviews, campaign versions, membership and consent events. Index district and status together and use stable source identifiers for idempotent imports. Queue bounded per-host fetch jobs with backoff, access-policy checks and freshness deadlines. Recompute scores only for changed evidence. Paginate reviewer queries and aggregate metrics in SQL. Store approval and audit events in one transaction. Partition by organisation, limit access by role and run scheduled retention checks.
