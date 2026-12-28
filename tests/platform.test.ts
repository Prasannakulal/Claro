import test from "node:test";
import assert from "node:assert/strict";
import {validOrigin,reviewer,local,project} from "../modules/platform/config.ts";
import {put,snapshot,remote} from "../modules/platform/db.ts";
import {respond} from "../modules/campaign/store.ts";
import {starter} from "../modules/campaign/rules.ts";

Object.assign(process.env,{NODE_ENV:"production",SUPABASE_URL:"https://mock.supabase.co",
  SUPABASE_PUBLISHABLE_KEY:"test-pub",SUPABASE_SECRET_KEY:"test-server",APP_ORIGIN:"https://demo.example",REVIEWER_IDS:"reviewer"});
test("production accepts only exact configured HTTPS origin",()=>{
  assert.equal(local("localhost:3000"),false);
  assert.equal(remote(),true);
  for(const origin of ["http://localhost:3000","http://demo.example","https://other.example","https://demo.example.wrong"])
    assert.equal(validOrigin(new Headers({origin,host:"demo.example"})),false);
  assert.equal(validOrigin(new Headers({origin:"https://demo.example",host:"demo.example"})),true);
});
test("require confirmed, allowed reviewer and successful server verification",async()=>{
  const check=(id:string,confirmed:boolean)=>reviewer("token",async(url,opts)=>{
    assert.equal(url,project()+"/auth/v1/user");
    assert.equal(new Headers(opts?.headers).get("apikey"),"test-pub");
    return Response.json({id,email_confirmed_at:confirmed?"confirmed":null});
  });
  assert.equal(await check("reviewer",true),"reviewer");
  assert.equal(await check("reviewer",false),null);
  assert.equal(await check("stranger",true),null);
  assert.equal(await reviewer("",async()=>{throw Error()}),null);
  assert.equal(await reviewer("expired",async()=>new Response(null,{status:401})),null);
  assert.equal(await reviewer("offline",async()=>{throw Error()}),null);
});
test("campaign response requires matching storage revision, including tester writes",async t=>{
  const original=global.fetch;
  t.after(()=>{global.fetch=original});
  let writes=0;
  global.fetch=async(url,opts)=>{
    assert.equal(new Headers(opts?.headers).get("apikey"),"test-server");
    if(opts?.method==="GET")return Response.json([{revision:9,payload:{version:3,status:"Approved",draft:starter,invites:[{token:"fixture",segment:"epc",status:"Pending"}]}}]);
    assert.match(String(url),/name=eq.campaign&revision=eq.9/);
    const row=JSON.parse(String(opts?.body));
    assert.equal(row.revision,10);
    assert.equal(row.payload.invites[0].status,"Joined");
    writes++;
    return Response.json([]);
  };
  await assert.rejects(respond("fixture","Joined","Hyderabad","Installation",true),/Concurrent update/);
  assert.equal(writes,1);
});
test("database errors never trigger a local fallback",async t=>{
  const original=global.fetch;
  t.after(()=>{global.fetch=original});
  global.fetch=async()=>new Response("private error",{status:403});
  await assert.rejects(snapshot("results"),/Database request failed: 403/);
  await assert.rejects(put("checks",[],0),/Database request failed: 403/);
});
