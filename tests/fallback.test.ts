import {test} from "node:test";
import assert from "node:assert/strict";
import {primaryFirst} from "../modules/ai/fallback.ts";
import {cases} from "../modules/evaluation/cases.ts";
import {pending} from "../modules/evaluation/queue.ts";
import type {Output} from "../modules/evaluation/report.ts";

const env={GROQ_API_KEY:"primary",GEMINI_API_KEY:"backup"};
test("Groq alone handles successes, unsupported goals and rejected model outputs",async()=>{
  for(const value of [{query:"valid"},{query:null,declined:true},{draft:null},{suggestions:null}]){
    const calls:string[]=[];
    const routed=await primaryFirst(async(provider,key)=>{
      calls.push(provider);assert.equal(key,"primary");return value;
    },async()=>assert.fail("unexpected fallback"),env);
    assert.equal(routed.result,value);
    assert.deepEqual(calls,["groq"]);
  }
});
test("outages call Gemini once using only its own key",async()=>{
  for(const error of [Error("HTTP 429"),Error("Provider HTTP 503"),new DOMException("timeout","TimeoutError"),Error("fetch failed",{cause:{code:"ECONNRESET"}})]){
    const calls:string[]=[];
    const routed=await primaryFirst(async(provider,key)=>{
      calls.push(provider);
      if(provider==="groq")throw error;
      assert.equal(key,"backup");return 1;
    },async()=>{calls.push("logged")},env);
    assert.deepEqual(calls,["groq","logged","gemini"]);
    assert.equal(routed.provider,"gemini");
  }
});
test("no retries on request errors or campaign rules, and no loop if backup fails",async()=>{
  for(const message of ["HTTP 400","Record tester feedback before requesting a suggestion.","Invalid draft"]){
    await assert.rejects(primaryFirst(async()=>{throw Error(message)},async()=>assert.fail(),env),{message});
  }
  let calls=0;
  await assert.rejects(primaryFirst(async()=>{calls++;throw Error("HTTP 503")},async()=>{},env),/503/);
  assert.equal(calls,2);
});
test("missing keys never result in credential cross-use",async()=>{
  const r=await primaryFirst(async(p,k)=>[p,k],async()=>{},{GEMINI_API_KEY:"backup"});
  assert.deepEqual(r.result,["gemini","backup"]);
  await assert.rejects(primaryFirst(async()=>assert.fail(),async()=>assert.fail(),{}),/not configured/);
});
test("evaluation skips earlier Gemini responses and stops once 25 outputs exist",()=>{
  const jobs=cases("groq",[],[]);
  const first=jobs[0];
  const out:Output={model:"gemini",task:first.task,id:"v1-gemini-0",prompt:first.prompt,answer:"x",rubric:"x",elapsedMs:1,at:"now"};
  const saved=new Map([[out.id,out]]);
  assert.equal(pending(jobs,saved).length,jobs.length-1);
  assert.ok(!pending(jobs,saved).includes(first));
  for(let i=0;i<24;i++)saved.set(String(i),{...out,id:String(i),prompt:"goal "+i});
  assert.deepEqual(pending(jobs,saved),[]);
});
