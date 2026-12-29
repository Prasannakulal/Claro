import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {mkdtemp,mkdir,writeFile,rm,readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {starter} from "../modules/campaign/rules.ts";
import {startSession,endSession} from "../modules/platform/preview.ts";

// Exercise the actual route handlers without a server, network, or project data.
test("search → bilingual preview → save → approve → consent, with storage and session failures",async t=>{
  const cwd=process.cwd();
  const folder=await mkdtemp(join(tmpdir(),"claro-routes-"));
  process.chdir(folder);
  const token=startSession();
  const hooks=registerHooks({resolve(specifier,context,next){
    if(specifier==="next/headers")return {shortCircuit:true,url:"data:text/javascript,"+encodeURIComponent(
      'export const cookies=async()=>({get:()=>({value:"'+token+'"})}); export const headers=()=>({});')};
    if(specifier==="next/navigation")return {shortCircuit:true,url:"data:text/javascript,export function redirect(){}"};
    if(specifier.startsWith(".")&&!specifier.endsWith(".ts")&&context.parentURL?.endsWith(".ts"))return next(specifier+".ts",context);
    return next(specifier,context);
  }});
  t.after(async()=>{hooks.deregister();process.chdir(cwd);await rm(folder,{recursive:true,force:true})});
  Object.assign(process.env,{NODE_ENV:"development",APP_ORIGIN:"",SUPABASE_URL:"https://fixture.supabase.co",CLARO_LOCAL_PREVIEW:"1",VERCEL:"",GROQ_API_KEY:"",GEMINI_API_KEY:""});
  const scout=await import("../app/api/scout/route.ts");
  const campaign=await import("../app/api/campaign/route.ts");
  const signup=await import("../app/api/join/route.ts");
  const analyst=await import("../app/api/analyst/route.ts");
  const evaluation=await import("../app/api/evaluation/route.ts");
  const origin="http://localhost:3000";
  function post(route:{POST:(req:Request)=>Promise<Response>},body:object){
    return route.POST(new Request(origin,{method:"POST",headers:{host:"localhost:3000",origin,"Content-Type":"application/json"},body:JSON.stringify(body)}));
  }
  await mkdir("data");
  const page="https://example.org/directory";
  const candidates=["install","epc"].map((_,i)=>({directoryPin:"506001",registration:"TSRE12345"+i,name:"Fixture "+i,sources:[page],locationHint:"Check district",addressClues:{district:"Warangal"}}));
  await writeFile("data/results.json",JSON.stringify({candidates,refreshedAt:new Date().toISOString()}));
  // No approvals or preloaded research. Only current corroborated observations.
  await writeFile("data/checks.json",JSON.stringify(candidates.map(({registration,name},i)=>({
    registration,name,kind:"Website",checked:new Date().toISOString(),matchedPin:"506001",
    source:"https://independent.example/evidence",summary:"Name match · service reported",
    pages:[{source:"https://independent.example/evidence",quote:i?"solar EPC services":"install solar",
      summary:"Name match",signals:["Directory domain","PIN matches",i?"Direct EPC claim":"Direct installation claim"]}]
  }))));
  t.mock.method(globalThis,"fetch",async()=>Response.json({choices:[{message:{content:JSON.stringify(starter)}}]}));
  const search=await post(scout,{goal:"Find 2 solar installers near Warangal"});
  assert.equal(search.status,200);
  const {runId,rows}=await search.json();
  assert.equal(rows.length,2);
  assert.ok(rows.every((r:{decision:string;proposed:boolean})=>r.decision==="Pending"&&r.proposed));
  process.env.GROQ_API_KEY="test";
  const preview=await post(campaign,{action:"prepare",runId});
  assert.equal(preview.status,200);
  const {model,count}=await preview.json();
  assert.equal(count,2);
  await assert.rejects(readFile("data/campaign.json"),{code:"ENOENT"});
  assert.equal((await post(campaign,{action:"save",runId,version:0,draft:starter,selected:["unrelated"]})).status,409);
  const saved=await post(campaign,{action:"save",runId,version:0,draft:starter});
  assert.equal((await saved.json()).state.source,model);
  const approved=await post(campaign,{action:"approve",runId,version:1,draft:starter});
  const {state}=await approved.json();
  assert.equal(state.invites.length,5);
  const request={action:"invitation",version:2,runId,token:state.invites[0].token,language:"te",follow:true};
  assert.equal((await post(campaign,{...request,version:1})).status,409);
  const copy=await (await post(campaign,request)).json();
  assert.ok(copy.copy.includes(starter.install.followUpTe));
  assert.equal(copy.path,"/join/"+request.token);
  const input={token:state.invites[0].token,event:"Joined",district:"Warangal",skill:"Installation"};
  assert.equal((await post(signup,input)).status,422);
  assert.equal((await post(signup,{...input,consent:true})).status,200);
  assert.equal((await post(signup,input)).status,409);
  assert.equal((await post(campaign,request)).status,410);
  const feedback=await (await post(campaign,{action:"feedback",runId,version:2})).json();
  assert.equal(feedback.invites[0].status,"Joined");
  assert.equal(feedback.invites[0].signup,undefined);
  const second=state.invites[1].token;
  assert.equal((await post(signup,{token:second,event:"Ignored"})).status,200);
  assert.equal((await post(campaign,{...request,token:second})).status,410);
  assert.equal((await post(signup,{token:input.token,event:"Withdraw"})).status,200);
  await writeFile("data/results.json","bad data");
  const rejected=await post(campaign,{action:"reject",version:2,runId});
  assert.equal(rejected.status,200);
  assert.equal((await rejected.json()).state.runId,runId);
  assert.equal((await post(signup,{token:state.invites[2].token,event:"Opened"})).status,410);
  assert.equal((await post(analyst,{ids:["TSRE123450"]})).status,503);
  await writeFile("data/runs.jsonl","bad data");
  assert.equal((await post(evaluation,{})).status,503);
  endSession(token);
  assert.equal((await post(scout,{})).status,403);
});
