import {remote,snapshot,put} from "../platform/db.ts";
import { mkdir,rename,writeFile } from "node:fs/promises";
import {join} from "node:path";
import {parseDirectory,directory} from "./tgredco.ts";
import {fetchDirectory,fetchSite,targets} from "./website.ts";
import {assess} from "../analyst/evidence.ts";
import {review,latestChecks} from "./review.ts";
import type {Plan} from "../ai/planner.ts";

async function loadPDF(){
  const bytes = await fetchDirectory();
  const {readPages} = await import("./pdf.ts");
  return readPages(bytes);
}
async function save(folder:string,file:string,value:unknown) {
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
  tools={pdf:loadPDF,site:fetchSite,folder:"data"}) {
  const steps:{source:string;message:string}[]=[];
  let catalog=current;
  const checks=new Map(saved);
  try {
    const pages=await tools.pdf();
    const parsed=parseDirectory(pages);
    const count=(items:typeof parsed.candidates)=>items.filter(c=>c.locationHint===query.district).length;
    if(parsed.candidates.length<Math.max(50,current.candidates.length*0.8) ||
        count(parsed.candidates)<Math.max(1,count(current.candidates)*0.8))
      throw new Error("Incomplete directory");
    catalog={...parsed,label:"TGREDCO · "+pages.length+" pages · "+new Date().toISOString().slice(0,10)};
    await save(tools.folder,"results.json",catalog);
    steps.push({source:directory,message:pages.length+" pages · "+parsed.candidates.length+" candidates"});
  } catch(error) {
    catalog=current;
    const reason=error instanceof Error && error.message==="Incomplete directory"?"Incomplete directory":"Directory unavailable";
    steps.push({source:directory,message:reason+" · retained "+current.candidates.length+" saved candidates"});
  }
  const eligible=catalog.candidates.filter(c=>!c.conflict && c.locationHint===query.district && targets.has(c.registration)).slice(0,query.count);
  for(const c of eligible){
    const source=targets.get(c.registration)!;
    try {
      const {summary}=assess(c.name,await tools.site(c.registration));
      checks.set(c.registration,{registration:c.registration,name:c.name,source,kind:"Website",summary,checked:new Date().toISOString()});
      steps.push({source,message:summary});
    } catch {
      steps.push({source,message:"Website unavailable or restricted · no new evidence"});
    }
  }
  if(eligible.length) await save(tools.folder,"checks.json",[...checks.values()]);
  return {catalog,checks,steps};
}
