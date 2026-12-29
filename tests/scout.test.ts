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
test("retain wrapped company names and avoid assigning ambiguous PINs",()=>{
 const parsed=parseDirectory([{page:1,text:"TSRE180001\nExample\nEnergy Pvt Ltd. # 1st Floor\nHyderabad 500 081\nTSRE180002\nExample Solar\nDistributors,\nHyderabad 500012 or 500034"}]);
 assert.equal(parsed.candidates[0].name,"Example Energy Pvt Ltd.");
 assert.equal(parsed.candidates[0].directoryPin,"500081");
 assert.equal(parsed.candidates[1].name,"Example Solar Distributors");
 assert.equal(parsed.candidates[1].directoryPin,undefined);
});
test("extracts dynamic district and non-personal address clues",()=>{
 const parsed=parseDirectory([{page:1,text:"TSRE180999\nKakatiya Solar Works\nPlot No. 42, Hanamkonda, Warangal - 506001\n9876543210 owner@kakatiyasolar.in"}]);
 const c=parsed.candidates[0];
 assert.equal(c.addressClues?.district,"Hanumakonda");
 assert.equal(c.addressClues?.plot,"42");
 assert.equal(c.directoryPin,"506001");
 assert.equal(c.businessDomain,"kakatiyasolar.in");
 assert.doesNotMatch(JSON.stringify(c),/9876543210|owner@/);
});

test("prefixed and wrapped supplier names never count as independent address clues",()=>{
  const rows=parseDirectory([{page:1,text:"TSRE180001\nM/s. Fixture Solar Pvt Ltd, Plot 42, Jubilee Hills, Hyderabad\nTSRE180002\nM/s.Fixture\nEnergy Pvt Ltd, Plot 14, Warangal"}]).candidates;
  assert.equal(rows[0].addressClues?.locality,"Jubilee Hills");
  assert.equal(rows[1].addressClues?.locality,undefined);
});

test("street names do not override the district and wrapped business suffixes stay in the name",()=>{
  const rows=parseDirectory([{page:1,text:"TSRE180001\nM/s. Fixture Solar\nSolutions\nWarangal Cross\nRoads, Khammam - 507003\nTSRE180002\nExample H\nNo. 22, Warangal Highway Road, Karimnagar. 505469\nTSRE180003\nOther Company\nHyderabad Road, Warangal 506001"}]).candidates;
  assert.deepEqual(rows.map(c=>c.addressClues?.district),["Khammam","Karimnagar","Warangal"]);
  assert.deepEqual(rows.map(c=>c.name),["Fixture Solar Solutions","Example","Other Company"]);
  assert.equal(rows[2].locationHint,"Check district");
});

import {sameSnapshot} from "../modules/scout/review.ts";
test("local replay retains conflicts and refuses a changed registration, PIN, domain or source",()=>{
  const parsed=parseDirectory([{page:1,text:"TSRE180001\nSolar One\nHyderabad 500001\nTSRE180001\nDifferent Name\nHyderabad 500001"}]);
  const saved={...parsed,label:"Previous import"};
  assert.equal(saved.candidates[0].conflict,true);
  assert.equal(sameSnapshot(saved,parsed),true);
  for(const change of [{conflict:undefined},{directoryPin:"500002"},{registration:"TSRE180003"},{businessDomain:"other.in"},{sources:["https://different.in"]}]){
    assert.equal(sameSnapshot({...saved,candidates:[{...saved.candidates[0],...change}]},parsed),false);
  }
});
