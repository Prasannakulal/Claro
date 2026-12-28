import {test} from "node:test";
import assert from "node:assert/strict";
import {report,reviewGrade,type Output} from "../modules/evaluation/report.ts";
import {cases} from "../modules/evaluation/cases.ts";

const sample:Output={id:"case-a",task:"Scout",prompt:"Goal",rubric:"District",answer:"Hyderabad",model:"Model",elapsedMs:2,at:"2026-12-28"};
const evaluation={step:"evaluation",sample,model:"Model",usage:{input:10,output:1,estimatedUSD:0.25}};
test("charge each reported response once, excluding diagnostics and tests from operating spend",()=>{
  const r=report([evaluation,{step:"start",model:"Model"},
    {step:"plan",model:"Model",metering:{input:2,output:2,estimatedUSD:0.5}},
    {step:"analyst",model:"Other",metering:{prompt:3,completion:2,estimatedUSD:1}},
    {step:"check_ai",model:"Model",metering:{input:5,output:1,estimatedUSD:0.25}},
    {step:"campaign",model:"Model",usage:null},{step:"campaign",model:"Model",usage:{input:-1,output:1,estimatedUSD:20}},
    {step:"failed"}],3);
  assert.deepEqual(r.total,{calls:6,input:20,output:6,usd:2,unknown:2});
  assert.equal(r.perLead,0.5);
  assert.equal(r.models.size,2);
  assert.equal(r.failures,1);
  assert.equal(r.accuracy,null);
  assert.equal(report([],0).perLead,null);
  assert.equal(report([evaluation],1).perLead,null);
});
test("only reviewed outputs enter accuracy, and changing a decision cannot inflate the sample",()=>{
  const {outputs}=report([evaluation],0);
  const valid={id:sample.id,correct:true,note:"Matches the district"};
  for(const bad of [{...valid,id:"unknown"},{...valid,note:" "},{...valid,note:"x".repeat(501)},null])
    assert.equal(reviewGrade(bad,outputs),undefined);
  const grade=reviewGrade(valid,outputs)!;
  const result=report([evaluation,{...evaluation,sample:{...sample,id:"pending"}},{step:"grade",grade},
    {step:"grade",grade:{...grade,correct:false,note:"Wrong count"}}],1);
  assert.equal(result.grades.size,1);
  assert.equal(result.accuracy,0);
  assert.equal(result.outputs.size,2);
});
test("transport failures produce no gradeable samples or raw provider messages",async t=>{
  t.mock.method(globalThis,"fetch",async()=>new Response("private",{status:429}));
  const old=process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY="test";
  t.after(()=>{if(old===undefined)delete process.env.GROQ_API_KEY;else process.env.GROQ_API_KEY=old});
  const [job]=cases("groq",[],[]);
  const event=await job.execute();
  assert.equal(event.error,"HTTP 429");
  assert.equal(report([event],0).outputs.size,0);
  assert.ok(!JSON.stringify(event).includes("private"));
});
test("distinguish unsupported requests from broken tool output and retain usage",async t=>{
  const old=process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY="test";
  t.after(()=>{if(old===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=old});
  for(const [args,expected] of [['{"district":"unsupported","count":1}',"Unsupported request"],["bad","Invalid or missing tool call"]]){
    const [job]=cases("gemini",[],[],async()=>Response.json({choices:[{message:{tool_calls:[{function:{name:"search_directory",arguments:args}}]}}],usage:{prompt_tokens:4,completion_tokens:2}}));
    const event=await job.execute();
    assert.equal(event.sample?.answer,expected);
    assert.equal(report([event],0).total.input,4);
  }
});

import {retryAfter,runJob} from "../modules/evaluation/retry.ts";
test("rate limits and service outages respect server wait times then recover",async t=>{
  const old=process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY="test";
  t.after(()=>{if(old===undefined)delete process.env.GROQ_API_KEY;else process.env.GROQ_API_KEY=old});
  const replies=[new Response("",{status:429,headers:{"Retry-After":"40"}}),new Response("",{status:503}),Response.json({choices:[]})];
  const [job]=cases("groq",[],[],async()=>replies.shift()!);
  const waits:number[]=[],attempts:number[]=[];
  const ok=await runJob(job,async(_,n)=>{attempts.push(n)},async ms=>{waits.push(ms)});
  assert.equal(ok,true);
  assert.deepEqual(attempts,[1,2,3]);
  assert.deepEqual(waits,[40000,10000]);
  assert.equal(retryAfter("Thu, 01 Jan 1970 00:00:30 GMT",10000),20000);
  assert.equal(retryAfter("invalid"),undefined);
});
test("pause on long waits and permanent errors and cap repeated rate limits",async()=>{
  for(const [error,retryAfterMs,expected] of [["HTTP 401",0,1],["HTTP 429",121000,1],["Provider HTTP 429",0,3],["HTTP 503",0,3]] as const){
    let calls=0;
    const ok=await runJob({id:"case",execute:async()=>{calls++;return {step:"evaluation",error,retryAfterMs}}},async()=>{},async()=>{});
    assert.equal(ok,false);
    assert.equal(calls,expected);
  }
});

import {failureLabel} from "../modules/evaluation/retry.ts";
test("Gemini batch retries timeouts with a fresh 90 second signal, keeping only the reply",async t=>{
  const old=process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY="test";
  t.after(()=>{if(old===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=old});
  const timeout=t.mock.method(AbortSignal,"timeout");
  const signals:AbortSignal[]=[],waits:number[]=[];
  const events:import("../modules/evaluation/report.ts").EventRow[]=[];
  const [job]=cases("gemini",[],[],async(_,opts)=>{
    signals.push(opts!.signal!);
    if(signals.length===1)throw new DOMException("private","TimeoutError");
    return Response.json({choices:[{message:{tool_calls:[{function:{name:"search_directory",arguments:'{"district":"Hyderabad","count":10}'}}]}}]});
  });
  assert.equal(await runJob(job,async event=>{events.push(event)},async ms=>{waits.push(ms)}),true);
  assert.deepEqual(waits,[5000]);
  assert.equal(events[0].error,"Request timed out");
  assert.equal(report(events,0).outputs.size,1);
  assert.notEqual(signals[0],signals[1]);
  assert.deepEqual(timeout.mock.calls.filter(c=>c.arguments[0]===90000).map(c=>c.result),signals);
});
test("connection errors expose only recognized failure labels and retry transient failures",async()=>{
  assert.equal(failureLabel(new Error("private",{cause:{code:"ENOTFOUND"}})),"ENOTFOUND");
  assert.equal(failureLabel(new Error("private",{cause:{code:"secret"}})),"Provider unavailable");
  assert.equal(failureLabel(new SyntaxError("private")),"Invalid provider JSON");
  let calls=0;
  const error=failureLabel(new Error("private",{cause:{code:"ECONNRESET"}}));
  await runJob({id:"case",execute:async()=>{calls++;return {step:"evaluation",error}}},async()=>{},async()=>{});
  assert.equal(calls,3);
});
