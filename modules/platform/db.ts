import {appendFile,mkdir,readFile} from "node:fs/promises";
import {filePreview,project} from "./config.ts";
export function remote(){
  if(filePreview())return false;
  return !!process.env.SUPABASE_URL || !!process.env.VERCEL || process.env.NODE_ENV==="production";
}
type Name="results"|"checks"|"research"|"campaign";
export type Snapshot<T>={revision:number;payload:T};
async function rest(endpoint:string,method="GET",body?:unknown,prefer="return=representation"){
  const key=process.env.SUPABASE_SECRET_KEY;
  if(!key)throw Error("Missing Supabase server configuration");
  const r=await fetch(project()+"/rest/v1/"+endpoint,{method,cache:"no-store",redirect:"error",
    signal:AbortSignal.timeout(15000),headers:{apikey:key,"Content-Type":"application/json",Prefer:prefer},
    body:body===undefined?undefined:JSON.stringify(body)});
  if(r.status===409)throw Error("Concurrent update. Reload and retry.");
  if(!r.ok)throw Error("Database request failed: "+r.status);
  return r.status===204||prefer==="return=minimal"?null:r.json();
}
export async function snapshot<T>(name:Name):Promise<Snapshot<T>|undefined>{
  const rows=await rest("claro_documents?select=revision,payload&name=eq."+name);
  return rows[0];
}
export async function readData(name:Name){
  if(!remote())return readFile("data/"+name+".json","utf8");
  const row=await snapshot(name);
  if(!row)throw Object.assign(Error("No saved data"),{code:"ENOENT"});
  return JSON.stringify(row.payload);
}
export async function put(name:Name,payload:unknown,previous:number){
  const updated_at=new Date().toISOString();
  const rows=previous===0?await rest("claro_documents","POST",{name,payload,updated_at}):
    await rest("claro_documents?name=eq."+name+"&revision=eq."+previous,"PATCH",{payload,revision:previous+1,updated_at});
  if(rows.length!==1)throw Error("Concurrent update. Reload and retry.");
}
export async function audit(payload:object){
  if(remote())return rest("claro_events","POST",{payload},"return=minimal");
  await mkdir("data",{recursive:true});
  await appendFile("data/runs.jsonl",JSON.stringify(payload)+"\n",{mode:0o600});
}

export async function searchEvent(id:string,step:"search_directory"|"campaign_preview"="search_directory"){
  if(typeof id!=="string"||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)) return;
  if(remote()){
    const rows=await rest("claro_events?select=payload&payload->>step=eq."+step+"&payload->>runId=eq."+id+"&limit=1");
    return rows[0]?.payload;
  }
  const lines=await readFile("data/runs.jsonl","utf8").catch(e=>{
    if(e.code==="ENOENT")return "";
    throw e;
  });
  for(const line of lines.split("\n")){
    if(!line.includes(id))continue;
    const event=JSON.parse(line);
    if(event.step===step && event.runId===id)return event;
  }
}

export async function readEvents():Promise<import("../evaluation/report.ts").EventRow[]>{
  if(!remote()){
    const raw=await readFile("data/runs.jsonl","utf8").catch(e=>{
      if(e.code==="ENOENT")return "";
      throw e;
    });
    return raw.split("\n").filter(Boolean).map(line=>JSON.parse(line));
  }
  const events=[];
  for(let offset=0;;){
    const rows=await rest("claro_events?select=payload&order=recorded_at.asc,id.asc&limit=500&offset="+offset);
    if(!rows.length)break;
    for(const row of rows)events.push(row.payload);
    offset+=rows.length;
    if(rows.length<500)break;
  }
  return events;
}
