import test from "node:test";
import assert from "node:assert/strict";
import {parseAgencies,fetchAgencies,agencyPDF} from "../modules/scout/sources/msedcl.ts";
import {sourceLabel} from "../modules/scout/source-label.ts";
import {inDistrict} from "../modules/ai/scout.ts";
import {evaluate} from "../modules/analyst/decisions.ts";
import {mergeCandidates} from "../modules/scout/merge.ts";

test("separate Maharashtra zones, preserve PDF references and keep unverified listings out of drafts",()=>{
  const pages=[{page:4,text:"Nanded Another Solar\nNashik Fixture Power\nPune Fixture Power\nLocal Solar\nLocal Solar"},
    {page:5,text:"Sr No Name of the Firm E-mail Phone No.\n1 Fixture Power contact@fixturepower.in 9876543210"}];
  const pune=parseAgencies(pages,"Pune");
  assert.equal(pune.length,2);
  assert.equal(pune[0].businessDomain,"fixturepower.in");
  assert.doesNotMatch(JSON.stringify(pune),/contact@|9876543210/);
  assert.ok(pune.every(c=>inDistrict(c,"Pune")&&!inDistrict(c,"Nashik")&&!c.directoryPin));
  assert.equal(pune[0].sources[0],agencyPDF+"#page=4");
  assert.equal(sourceLabel(pune[0].sources[0]),"MSEDCL · PDF page 4");
  assert.equal(sourceLabel("https://www.openstreetmap.org/node/1"),"OpenStreetMap listing");
  assert.equal(evaluate(pune[0]).proposed,false);
  assert.equal(mergeCandidates(pune,parseAgencies(pages,"Nashik")).candidates.length,3);
  assert.equal(mergeCandidates(pune,parseAgencies(pages,"Pune")).candidates.length,2);
});

test("restricted government PDF is skipped before downloading vendor data",async()=>{
  const urls:string[]=[];
  const result=await fetchAgencies("Pune",async url=>{
    urls.push(url);return new Response("User-agent: *\nDisallow: /");
  });
  assert.equal(urls.length,1);
  assert.equal(result.candidates.length,0);
  assert.match(result.step.message,/restricted/);
});
