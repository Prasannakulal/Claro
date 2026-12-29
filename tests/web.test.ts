import {test} from "node:test";
import assert from "node:assert/strict";
import {visibleText,fetchSite} from "../modules/scout/website.ts";
import {assess} from "../modules/analyst/evidence.ts";

test("ignore scripts, hidden text and forms, retain footer evidence",()=>{
  assert.equal(visibleText('<script>Bad</script><form>Bad</form><div hidden>Bad</div><footer>A &amp; <b>B</b></footer>'),"A & B");
});
test("recognize legal suffix variants and installation mentions",()=>{
  assert.equal(assess("Example Pvt. Ltd.","Example Private Limited\nSolar installation").installationMention,true);
});
test("mismatched businesses cannot inherit service evidence",()=>{
  assert.equal(assess("Example Pvt Ltd","Other Solar Installers").installationMention,false);
});
test("negated service is not positive evidence",()=>{
  assert.equal(assess("Example","Example offers no solar installation").installationMention,false);
});
test("reject unregistered target before requesting",async()=>{
  await assert.rejects(fetchSite("https://invalid.example"),/Unknown site/);
});
test("stop at robots restrictions",async()=>{
  let calls=0;
  await assert.rejects(fetchSite("TSRE180005",async()=>{
    calls++;
    return new Response("User-agent: *\nDisallow: /");
  }),/Restricted/);
  assert.equal(calls,1);
});
test("fail closed on unavailable policy",async()=>{
  await assert.rejects(fetchSite("TSRE180005",async()=>new Response("",{status:503})),/Cannot verify/);
});

import {research,businessClues} from "../modules/scout/research.ts";
import {sourcesFor} from "../modules/scout/website.ts";
import {parseDirectory} from "../modules/scout/tgredco.ts";
const company=parseDirectory([{page:1,text:"TSRE180173\nExample Power and Infra Pvt Ltd\nHyderabad"}]).candidates[0];
test("multi-page checks separate shared brand clues from legal identity and services",async()=>{
  const clues=businessClues("Plot 122, Hyderabad 500 032\nmail@example.org");
  const data=await research(company,async(_,i)=>{
    if(i===0)throw Error("unavailable");
    if(i===1)return "Example Group founder. Plot No. 122, 500032. info@example.org";
    if(i===2)return "Example Power & Infra Private Limited";
    return "Other Company offers solar installation";
  },clues);
  assert.equal(data?.summary,"Name match · service unclear");
  assert.equal(data?.source,sourcesFor(company.registration)[2]);
  assert.equal(data?.pages[1].signals.length,4);
  assert.doesNotMatch(JSON.stringify(data),/@|500032|Other Company/);
});
test("check every approved page even after a failed contact page",async()=>{
  const data=await research(company,async(_,i)=>{
    if(i!==3)throw Error("offline");
    return "Example Power & Infra Pvt. Ltd.\nWe install rooftop solar panels.";
  });
  assert.equal(data?.summary,"Name match · installation mentioned");
  assert.equal(data?.pages.length,5);
  assert.equal(await research(company,async()=>{throw Error()}),undefined);
});
test("generic domains, DIY guides and third-party mentions cannot confirm service",()=>{
  assert.equal(businessClues("name@gmail.com").domain,undefined);
  for(const phrase of ["How to install solar panels","Third-party solar installation","We don’t install solar panels"])
    assert.equal(assess("Example","Example "+phrase).installationMention,false);
});
