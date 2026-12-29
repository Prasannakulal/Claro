import {test} from "node:test";
import assert from "node:assert/strict";
import {plan,validate,models} from "../modules/ai/planner.ts";
import {searchDirectory} from "../modules/ai/scout.ts";
import {parseDirectory} from "../modules/scout/tgredco.ts";

const query = {district:"Hyderabad",count:2} as const;
const call = {name:"search_directory",arguments:JSON.stringify(query)};
for(const provider of ["groq","gemini"] as const) {
  test(provider+" parses tool calls and tracks usage",async()=>{
    const result = await plan(provider,"Find two","test",async(url,opts)=>{
      assert.equal(url,models[provider].url);
      assert.equal(JSON.parse(String(opts?.body)).tools.length,1);
      return Response.json({choices:[{message:{tool_calls:[{function:call}]}}],usage:{prompt_tokens:20,completion_tokens:10}});
    });
    assert.deepEqual(result.query,query);
    assert.equal(result.metering?.estimatedUSD,provider==="groq"?0.000007:0.000105);
  });
}
test("refuse unknown tools, out of scope goals and extra arguments",()=>{
  assert.throws(()=>validate({...call,name:"send"}));
  for (const arg of [{count:51},{count:0},{district:"Other"},{url:"https://example.org"}])
    assert.throws(()=>validate({...call,arguments:JSON.stringify({...query,...arg})}));
});
test("reject multiple calls and preserve usage",async()=>{
  const r = await plan("groq","goal","test",async()=>Response.json({
    choices:[{message:{tool_calls:[{function:call},{function:call}]}}],usage:{prompt_tokens:1,completion_tokens:3}}));
  assert.equal(r.query,null);
  assert.equal(r.metering?.output,3);
});
test("provider error does not leak body or trigger another call",async()=>{
  let attempts=0;
  await assert.rejects(plan("gemini","goal","test",async()=>{
    attempts++;return new Response("sensitive details",{status:429});
  }),{message:"HTTP 429"});
  assert.equal(attempts,1);
});
test("do not pad results with another district",()=>{
  const data = parseDirectory([{page:1,text:"TSRE180005\nAditi Solar\nMedchal\nTSRE180027\nFour Solar\nHyderabad"}]);
  const result=searchDirectory(data.candidates,query,new Map());
  assert.equal(result.rows.length,1);
  assert.equal(result.rows[0].status,"Needs review");
});
test("never send Groq credentials to Gemini",async()=>{
  let sent=false;
  await assert.rejects(plan("gemini","goal","gsk_example",async()=>{
    sent=true; return new Response();
  }), /Check the provider/);
  assert.equal(sent,false);
});

import {mentionsDistrict} from "../modules/ai/planner.ts";
test("reject guessed districts before running Scout, including the near-me regression",()=>{
  assert.equal(mentionsDistrict("Find solar installers near me","Hyderabad"),false);
  assert.equal(mentionsDistrict("Find installers in Mumbai","Hyderabad"),false);
  assert.equal(mentionsDistrict("Find installers in Hyderabad","Medchal–Malkajgiri"),false);
  assert.equal(mentionsDistrict("Find installers in MEDCHAL-MALKAJGIRI","Medchal–Malkajgiri"),true);
  assert.equal(mentionsDistrict("హైదరాబాద్‌లో ఐదుగురు సోలార్ ఇన్‌స్టాలర్లను కనుగొనండి","Hyderabad"),true);
  assert.equal(mentionsDistrict("Find 20 solar installers near Warangal","Warangal"),true);
  const wData = parseDirectory([{page:1,text:"TSRE180999\nKakatiya Solar\nPlot 42, Warangal - 506001"}]);
  assert.equal(searchDirectory(wData.candidates,{district:"Warangal",count:10},new Map()).rows.length,1);
});
