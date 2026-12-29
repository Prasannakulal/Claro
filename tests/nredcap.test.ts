import { test } from "node:test";
import assert from "node:assert/strict";
import { parseNredcap } from "../modules/scout/sources/nredcap.ts";

test("parses Andhra Pradesh NREDCAP rows without leaking personal email addresses", () => {
  const sample = `List of Empaneled suppliers
Sl.No Name & Address of the firm Category in KWp
1
M/s Sunrays Green Power Solutions,
Sy. No.196/1, Vellatur Road, Bhatthiprolu(V&M), Bapatla Dist.–522256
Email Id: info@sunraysgps.com
1-100KWp
2
M/s Vamana Solar EPC,
Ground Floor, Dr. No:60-9-10/5,7th lane, Siddhartha Nagar, Vijayawada, NTR District-520010
Email Id: vamanasolarepc@gmail.com
1-500KWp`;
  const rows = parseNredcap([{ page: 1, text: sample }]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].registration, "NREDCAP-001");
  assert.equal(rows[0].businessDomain, "sunraysgps.com");
  assert.equal(rows[0].directoryPin, "522256");
  assert.equal(rows[0].addressClues?.district, "Bapatla");
  assert.equal(rows[1].addressClues?.district, "Vijayawada");
  assert.equal(rows[1].businessDomain, undefined);
  assert.doesNotMatch(JSON.stringify(rows), /info@|vamanasolarepc@/);
});
