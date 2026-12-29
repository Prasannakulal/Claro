import {inDistrict} from "../ai/scout.ts";
import {mergeCandidates} from "./merge.ts";
import {remote,snapshot,put} from "../platform/db.ts";
import { mkdir,rename,writeFile } from "node:fs/promises";
import {join} from "node:path";
import {parseDirectory,directory} from "./tgredco.ts";
import {fetchDirectory,targets} from "./website.ts";
import {businessClues,research,readSite,type Clues} from "./research.ts";
import {review,latestChecks} from "./review.ts";
import type {Plan} from "../ai/planner.ts";

export async function loadPDF(){
  const bytes = await fetchDirectory();
  const {readPages} = await import("./pdf.ts");
  return readPages(bytes);
}
export async function save(folder:string,file:string,value:unknown) {
  if(folder==="data" && remote()){
    const name=file==="checks.json"?"checks":"results";
    const prior=await snapshot(name);
    return put(name,value,prior?.revision??0);
  }
  await mkdir(folder,{recursive:true});
  const tmp = join(folder,crypto.randomUUID()+".tmp");
  await writeFile(tmp,JSON.stringify(value),{mode:0o600});
  await rename(tmp,join(folder,file));
}

export async function refresh(query:Plan, current:Awaited<ReturnType<typeof review>>,
  saved:Awaited<ReturnType<typeof latestChecks>>,
  tools={pdf:loadPDF,site:readSite,folder:"data"}, priority=new Map<string,number>()) {
  // Leave time for provider fallback, storage and the response before the browser timeout.
  const deadline=Date.now()+60000;
  const steps:{source:string;message:string}[]=[];
  const {catalog,clues,steps:updates}=await refreshDirectory(query,current,tools.pdf);
  steps.push(...updates);
  const checks=new Map(saved);
  if(catalog!==current)await save(tools.folder,"results.json",catalog);
  const eligible=catalog.candidates.filter(c=>inDistrict(c,query.district) && targets.has(c.registration))
    .sort((a,b)=>(priority.get(b.registration)??0)-(priority.get(a.registration)??0)).slice(0,query.count);
  // Distinct, fixed hosts. Bound simultaneous downloads and retain priority order in the log.
  let updated=false;
  const results=[];
  for(let i=0;i<eligible.length;i+=4){
    results.push(...await Promise.all(eligible.slice(i,i+4).map(checkSite)));
  }
  steps.push(...results);
  async function checkSite(c:typeof eligible[number]){
    const source=targets.get(c.registration)!;
    const data=await research(c,async(id,index)=>{
      if(Date.now()>=deadline)throw Error("Refresh time limit");
      return tools.site(id,index);
    },clues.get(c.registration));
    if(!data)return {source,message:"Website unavailable or restricted · no new evidence"};
    updated=true;
    checks.set(c.registration,data);
    const available=data.pages.filter(p=>p.summary!=="Unavailable or restricted").length;
    return {source:data.source,message:data.summary+" · "+available+"/"+data.pages.length+" pages read"+(available<data.pages.length?" · some pages unavailable":"")};
  }
  if(updated) await save(tools.folder,"checks.json",[...checks.values()]);
  return {catalog,checks,steps};
}

export async function refreshDirectory(query:Plan,current:Awaited<ReturnType<typeof review>>,pdf=loadPDF){
  const steps:{source:string;message:string}[]=[];
  let catalog=current;
  const clues=new Map<string,Clues>();

  try {
    const pages=await pdf();
    const parsed=parseDirectory(pages,(id,row)=>{if(targets.has(id))clues.set(id,businessClues(row))});
    const count=(items:typeof parsed.candidates)=>items.filter(c=>inDistrict(c,query.district)).length;
    const original=current.candidates.filter(c=>c.sources.some(url=>url.startsWith(directory)));
    const other=current.candidates.filter(c=>!c.sources.some(url=>url.startsWith(directory)));
    if(parsed.candidates.length<Math.max(50,original.length*0.8) ||
        count(parsed.candidates)<Math.max(1,count(original)*0.8))
      throw new Error("Incomplete directory");
    catalog={...parsed,refreshedAt:new Date().toISOString(),candidates:mergeCandidates(parsed.candidates,other).candidates,label:"TGREDCO · "+pages.length+" pages · "+new Date().toISOString().slice(0,10)};

    steps.push({source:directory,message:pages.length+" pages · "+parsed.candidates.length+" candidates"});
  } catch(error) {
    catalog=current;
    clues.clear();
    const reason=error instanceof Error && error.message==="Incomplete directory"?"Incomplete directory":"Directory unavailable";
    steps.push({source:directory,message:reason+" · retained "+current.candidates.length+" saved candidates"});
  }
  return {catalog,clues,steps};
}
