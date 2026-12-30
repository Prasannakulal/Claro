import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {starter,budget,message,segments,validate,transition,type Member} from "../modules/campaign/rules.ts";
import {commit,loadCampaign} from "../modules/campaign/store.ts";
import {generate} from "../modules/campaign/generate.ts";
const members=(n:number):Member[]=>Array.from({length:n},(_,i)=>({id:"fixture-"+i,name:"Not shared",segment:i%2?"epc":"install"}));
const full={install:{...starter.install,reward:1000},epc:{...starter.epc,reward:1000}};
test("both segments share one budget and include the exact boundary",()=>{
  assert.equal(budget(full,members(50)),50000);
  assert.throws(()=>budget(full,members(51)),/50,000/);
  assert.equal(budget(starter,members(3)),1800);
});
test("reject invalid individual rewards and repeats",()=>{
  for(const reward of [1001,0,-1,NaN,Infinity,5.5])assert.throws(()=>budget({...starter,install:{...starter.install,reward}},members(1)));
  assert.throws(()=>budget(starter,[...members(1),...members(1)]),/once/);
});
test("test and opt-out text stay attached to each translation and follow-up",()=>{
  for(const s of segments)for(const te of [true,false])for(const follow of [true,false]){
    const text=message(s,starter[s],te,follow);
    assert.match(text,/Skip and opt out/);assert.ok(text.includes("₹"+starter[s].reward));
    assert.match(text,te?/పరీక్ష/:/Test only/);
  }
});
test("reject missing translation, duplicate benefit amounts and claims",()=>{
  for(const patch of [{telugu:"only English"},{english:"Win ₹5000"},{followUp:"Guaranteed projects"}])
    assert.throws(()=>validate({...starter,install:{...starter.install,...patch}},members(3)));
});
test("approval requires persisted unchanged draft and rechecks both caps",async t=>{
  const folder=await mkdtemp(join(tmpdir(),"claro-test-"));
  t.after(()=>rm(folder,{force:true,recursive:true}));
  const audience=members(3);
  const initial=await loadCampaign(audience,folder);
  assert.throws(()=>transition(initial,"approve",starter,audience));
  const saved=await commit(0,"save",starter,audience,undefined,folder);
  assert.throws(()=>transition(saved,"approve",starter,members(2)));
  assert.throws(()=>transition(saved,"approve",full,audience));
  assert.throws(()=>transition(saved,"approve",full,members(51)),/50,000/);
  assert.throws(()=>transition(saved,"approve",{...starter,epc:{...starter.epc,reward:1001}},audience),/1,000/);
  const approved=await commit(1,"approve",starter,audience,undefined,folder);
  assert.equal(approved.status,"Approved");
  await assert.rejects(commit(1,"reject",starter,audience,undefined,folder),/Stale/);
  assert.equal(transition(approved,"save",full,audience).status,"Draft");
  const rejected=transition(approved,"reject",starter,audience);
  assert.throws(()=>transition(rejected,"approve",starter,audience));
});
test("both providers get segment counts without contact data",async()=>{
  for(const provider of ["gemini","groq"] as const){
    process.env[provider==="gemini"?"GEMINI_API_KEY":"GROQ_API_KEY"]="test";
    const result=await generate(provider,members(3),async(_,options)=>{
      const body=String(options?.body);
      assert.doesNotMatch(body,/Not shared|fixture-/);
      assert.match(body,/install=2, epc=1/);
      const fn={name:"draft_campaign",arguments:JSON.stringify(starter)};
      return Response.json({choices:[{message:{tool_calls:[{function:fn}]}}],usage:{prompt_tokens:12,completion_tokens:30}});
    });
    assert.deepEqual(validate(result.draft,members(3)),starter);
    assert.equal(result.usage?.output,30);
  }
});

test("reject implicit earnings and pressure in English and Telugu",()=>{
  for(const text of ["We promise a fixed monthly income.","Only a few spots left, hurry!","హామీ ఆదాయం పొందండి","ఈరోజు మాత్రమే అవకాశం"]){
    const field=/[a-z]/i.test(text)?"english":"telugu";
    assert.throws(()=>validate({...starter,install:{...starter.install,[field]:text}},members(2)));
  }
});

test("reject recycled segment messages and identical follow-ups",()=>{
  assert.throws(()=>validate({...starter,epc:{...starter.epc,english:starter.install.english}},members(2)),/each group/);
  assert.throws(()=>validate({...starter,install:{...starter.install,followUpTe:starter.install.telugu}},members(2)),/follow-up/);
});

test("next draft uses aggregate outcomes without signup details or private tokens",async()=>{
  process.env.GROQ_API_KEY="test";
  const state={version:2,updated:"",status:"Approved" as const,draft:starter,audience:members(2),source:"starter",
    invites:[{token:"private-token",segment:"install" as const,status:"Joined" as const,
      signup:{district:"Warangal" as const,skill:"Maintenance" as const,consentAt:"private-date"}}]};
  const result=await generate("groq",members(2),async(_,options)=>{
    const prompt=JSON.parse(String(options?.body)).messages[0].content;
    assert.match(prompt,/"joined":1/);
    assert.match(prompt,/"reward":500/);
    assert.doesNotMatch(prompt,/private-token|Warangal|Maintenance|private-date|fixture-/);
    return Response.json({choices:[{message:{content:JSON.stringify(starter)}}]});
  },state);
  assert.equal(result.feedbackRounds,1);
});
