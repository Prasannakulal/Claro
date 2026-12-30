# Claro Engineer Network

I tested the assignment’s example in Warangal. Of the 20 installers requested, Scout found 15 businesses. Only one had enough evidence for a campaign. The other 14 stayed visible so the reviewer could see what was missing.

### Pilot results

I chose Hyderabad and Warangal to see how the same search works in two districts with very different numbers of listings. I used the business address to define “near”. A reviewer still needs to confirm how far a crew will travel.

| District | Requested | Listings found | Eligible for a draft |
|---|---|---|---|
| Hyderabad | 10 | 205 | 4 |
| Warangal | 20 | 15 | 1 |

Four businesses initially appeared under Warangal because their addresses mentioned roads named after the city. Their offices were in Khammam or Karimnagar. I changed the parser to ignore those road names when identifying the district.

### Coverage across three states

The local directory contained 733 records on 30 December 2026. The table shows the three locations with the most listings in each state. These counts include businesses that still need verification.

| State | Top three locations by number of listings |
|---|---|
| Telangana | Hyderabad (205), Medchal–Malkajgiri (79), Ranga Reddy (60) |
| Maharashtra | Pune (16), Nashik (11), Nagpur (9) |
| Andhra Pradesh | Visakhapatnam (8), Vijayawada (3), Kurnool (3) |

Scout combines TGREDCO and NREDCAP directories, historical MSEDCL service zones and OpenStreetMap listings. For example, 15 Pune listings came from the MSEDCL zone list and one came from the map. A service zone alone does not confirm a local office.

I compared 17 business records with other sources in detail. Ten had issues that needed review.

### What I left out

I kept one active campaign so the reviewer can revoke all links at once. I left out payments, job scheduling and automatic messaging. Only consenting testers receive links.

## How the search works

I used one Next.js application to run the search, check the evidence and prepare the campaign. Each step has its own log entry. If a website fails, I can see where the search stopped and retry that step.

```mermaid
flowchart TD
 A[Scout validates the goal] --> B[Fetch and merge public records]
 B --> C[Analyst scores linked evidence]
 C -->|Eligible| D[Campaign draft]
 C -->|Unresolved| E[Review or exclude]
 E -->|Resolved| D
 D --> F[Reviewer approval]
 F --> G[Tester signup]
 G -->|Aggregate outcomes| D
 C --> H[(Supabase)]
 F --> H
 G --> H
```

### Finding businesses

Scout checks saved records first. If the Telangana directory is missing or out of date, it tries to download the TGREDCO supplier PDF. It keeps the page link for each record, merges duplicates and checks business websites and other public listings.

Each search can check up to 50 businesses over three rounds. If a source is unavailable, the app shows what it could confirm from the remaining evidence.

### Where I used AI

Groq reads the request, identifies the district and count, and helps classify service descriptions. Gemini takes over if Groq is unavailable. The application checks the model’s answers against the request and the source text.

For example, the model once chose Hyderabad for “find solar installers near me”. The app now asks for a district before running a search like that.

### How a business qualifies

The code awards 20 points for a listing, 25 for a legal name match and 20 for a matching address. Installation work earns 35 points. Engineering, procurement and construction (EPC) work earns 25 instead.

A business needs at least 85 points, evidence from the last seven days and no unresolved conflicts. The reviewer can open the sources and hold a business for further checks. The app does not confirm current GST or MSME registration.

## Campaign approval and signup

The campaign manager drafts an invitation and a follow-up in English and Telugu for each group. The reviewer can edit the offer, remove a recipient or reject the campaign.

### An example from my test

I used a training workshop for installation crews because they can practise commissioning and fault checks. For EPC firms, I chose a handover kit so the teams involved can agree on who handles inspections and maintenance.

| Offer | Recipients | Value each | Total |
|---|---|---|---|
| Training workshop | 2 | INR 500 | INR 1,000 |
| Handover kit | 1 | INR 800 | INR 800 |
| Total | 3 |  | INR 1,800 |

The server checks both limits before approval. Each engineer can receive up to INR 1,000 in benefits, and the campaign must stay within INR 50,000. Changes to the saved offer or audience require a new approval.

### What happens after approval

Approval creates five private test links. An engineer can opt out or choose a district and skill, then give consent to join. The district leaderboard shows an alias, points and a sample benefit. Withdrawing consent removes the signup and leaderboard entry.

I would compare joins and opt-outs by group before changing the next invitation. The AI uses totals from up to three campaigns to suggest a change. I treat an unanswered invitation as an unknown outcome.

### How I would measure success

I would track how many requested places we can fill, the time to approve a draft and the model cost per eligible lead. I also reviewed 27 AI responses across 15 different prompts to check where the model made mistakes.

### TLS constraints on state portals and what replaces them

While **TGREDCO** (Telangana) and **MSEDCL** (Maharashtra) fetch cleanly over strict HTTPS, two other state portals—`nredcap.in` (Andhra Pradesh) and `rooftop.mpcz.in` (Madhya Pradesh)—omit their intermediate SSL certificates, causing Node.js and serverless hosts to fail with `UNABLE_TO_VERIFY_LEAF_SIGNATURE`.

- **Temporary approach:** Rather than weakening security by disabling TLS verification (`rejectUnauthorized: false`), we kept strict HTTPS everywhere, parsed a browser-downloaded copy of the NREDCAP 2024–25 PDF locally (`modules/scout/sources/nredcap.ts`), and seeded those verified AP records into Supabase.
- **Production replacement:** Bundle the official intermediate CA certificate via `NODE_EXTRA_CA_CERTS` (or `https.Agent({ ca })`), or run a scheduled Playwright/Chromium worker (which resolves AIA intermediate certificates automatically while keeping full TLS validation) to sync quarterly PDFs into private object storage.

### Scaling to 100,000 profiles

I would move the current data snapshots into separate tables for suppliers, evidence, campaigns and consent. Indexing by district and eligibility would let reviewers load one page at a time. Background workers would refresh stale records, respect each site’s rate limits and retry failed checks.

For this assessment, I plan to delete the collected data and logs 30 days after review.
