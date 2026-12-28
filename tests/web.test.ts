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
