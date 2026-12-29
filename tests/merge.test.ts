import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDirectory } from "../modules/scout/tgredco.ts";
import { mergeCandidates } from "../modules/scout/merge.ts";
import { fetchSecondaryDirectory, parseGenericVendorPdf, parseVendorTable } from "../modules/scout/sources/secondary.ts";

test("parses messy HTML vendor table without leaking contact details", () => {
  const html = `<table>
    <tr><th>Sr</th><th>Company Name</th><th>Address</th><th>Email</th></tr>
    <tr><td>1</td><td>M/s. Aditi Solar Private Limited</td><td>Plot 42, Hyderabad - 500090</td><td>9876543210 info@aditisolar.in</td></tr>
    <tr><td>2</td><td>Warangal Sun Power</td><td>Hanamkonda, Warangal 506001</td><td><a href="https://warangalsun.in">Website</a></td></tr>
  </table>`;
  const rows = parseVendorTable(html, "https://example.in/vendors", "PMSG");
  assert.equal(rows.length, 2);
  assert.equal(rows[0].businessDomain, "aditisolar.in");
  assert.equal(rows[0].directoryPin, "500090");
  assert.equal(rows[1].addressClues?.district, "Warangal");
  assert.equal(rows[1].businessDomain, "warangalsun.in");
  assert.doesNotMatch(JSON.stringify(rows), /9876543210|info@/);
});

test("merges duplicates across TGREDCO and secondary source while preserving all source links", () => {
  const primary = parseDirectory([
    { page: 1, text: "TSRE180005\nM/s. Aditi Solar Pvt. Ltd.\nMedchal dist. Hyderabad - 500 090" },
  ]).candidates;
  const secondary = parseVendorTable(
    `<table><tr><td>1</td><td>Aditi Solar Private Limited</td><td>Hyderabad 500090</td><td>contact@aditisolar.in</td></tr>
     <tr><td>2</td><td>Kakatiya Solar</td><td>Warangal 506001</td><td>sales@kakatiyasolar.in</td></tr></table>`,
    "https://pmsuryaghar.gov.in/vendors",
    "PMSG"
  );
  const { candidates, duplicatesMerged, added } = mergeCandidates(primary, secondary);
  assert.equal(duplicatesMerged, 1);
  assert.equal(added, 1);
  assert.equal(candidates.length, 2);
  assert.equal(candidates[0].sources.length, 2);
  assert.equal(candidates[0].businessDomain, "aditisolar.in");
  assert.equal(candidates[1].addressClues?.district, "Warangal");
});

test("parses secondary PDF and recovers gracefully when secondary site is down", async () => {
  const pdfRows = parseGenericVendorPdf(
    [{ page: 1, text: "1. Deccan Solar Works\nWarangal - 506002\n9999999999 hello@deccansolar.in" }],
    "https://example.in/goa.pdf"
  );
  assert.equal(pdfRows.length, 1);
  assert.equal(pdfRows[0].businessDomain, "deccansolar.in");
  assert.doesNotMatch(JSON.stringify(pdfRows), /9999999999|hello@/);

  const res = await fetchSecondaryDirectory("https://example.in/vendors", async () => {
    throw new Error("Connection refused");
  });
  assert.equal(res.candidates.length, 0);
  assert.match(res.step.message, /unavailable/i);
});

test("matches on businessDomain or similar core name in same district and flags doubtful pairs", () => {
  const primary = parseDirectory([
    { page: 1, text: "TSRE180901\nM/s. Kakatiya Solar Systems Pvt. Ltd.\nWarangal - 506001" },
  ]).candidates;
  const secondary = [
    {
      registration: "OSM-1",
      name: "Kakatiya Solar Systems",
      locationHint: "Check district",
      addressClues: { district: "Warangal" },
      sources: ["https://www.openstreetmap.org/node/1"],
      status: "Needs review" as const,
    },
    {
      registration: "OSM-2",
      name: "Kakatiya Solar Tech",
      locationHint: "Check district",
      addressClues: { district: "Warangal" },
      sources: ["https://www.openstreetmap.org/node/2"],
      status: "Needs review" as const,
    },
  ];
  const merged = mergeCandidates(primary, secondary);
  assert.equal(merged.duplicatesMerged, 1);
  assert.equal(merged.added, 1);
  assert.equal(merged.doubtfulPairs.length, 1);
  assert.equal(merged.doubtfulPairs[0].incoming.name, "Kakatiya Solar Tech");
});
