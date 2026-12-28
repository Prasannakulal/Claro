import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDirectory } from "../modules/scout/tgredco.ts";
import { readPages } from "../modules/scout/pdf.ts";

const row = "2 TSRE180005\nM/s. Aditi Solar Pvt. Ltd.,\nMedchal dist. Hyderabad - 500 090\n0000000000 test@example.invalid";
test("extracts business fields only, with the more specific location clue", () => {
  const [candidate] = parseDirectory([{page:1,text:row}]).candidates;
  assert.equal(candidate.name, "Aditi Solar Pvt. Ltd.");
  assert.equal(candidate.locationHint, "Medchal–Malkajgiri");
  assert.doesNotMatch(JSON.stringify(candidate), /0000000000|@/);
  assert.equal(candidate.status,"Needs review");
});
test("merges repeated registration and keeps page references", () => {
  const result = parseDirectory([1,2].map(page=>({page,text:row})));
  assert.equal(result.duplicates,1);
  assert.equal(result.candidates[0].sources.length,2);
});
test("conflicting names require review", () => {
  const result = parseDirectory([{page:1,text:row+"\n"+row.replace("Aditi","TEST")}]);
  assert.match(result.issues[0],/Conflicting/);
});
test("joins a wrapped legal suffix", () => {
  const result = parseDirectory([{page:2,text:"TSRE180027\nM/s. Four Solar Energy Systems Pvt.\nLtd.,\nHyderabad"}]);
  assert.equal(result.candidates[0].name,"Four Solar Energy Systems Pvt. Ltd.");
});
test("reports unreadable pages and continues", () => {
  const result = parseDirectory([{page:1,text:""},{page:2,text:row}]);
  assert.equal(result.issues.length,1);
  assert.equal(result.candidates.length,1);
});
test("rejects HTML masquerading as a PDF", async () => {
  await assert.rejects(readPages(Buffer.from("<html>")), /Expected a PDF/);
});
test("scheme rows and publisher footer never supply another business's location",()=>{
  const r=parseDirectory([{page:1,text:"1 TSRE180005\nExample Solar\nKhammam\n2 PM SURYA\nGHAR\nOther Solar\nHyderabad\n3 TSRE180006\nTest Energy\nTELANGANA RENEWABLE ENERGY DEVELOPMENT CORPORATION LIMITED\n(TGREDCO) HYDERABAD"}]);
  assert.equal(r.candidates.length,2);
  assert.ok(r.candidates.every(c=>c.locationHint==="Check district"));
  assert.match(r.issues[0],/scheme/);
});
