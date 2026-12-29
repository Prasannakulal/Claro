import {readData,remote,put,snapshot} from "../platform/db.ts";
import {mkdir,readFile,rename,unlink,writeFile} from "node:fs/promises";
import {evaluate,decide,type Entry} from "./decisions.ts";
import type {Candidate} from "../scout/tgredco.ts";
import type {latestChecks} from "../scout/review.ts";

type Checks=Awaited<ReturnType<typeof latestChecks>>;
async function entries(folder:string):Promise<Entry[]>{
  try{return JSON.parse(folder==="data"?await readData("research"):await readFile(folder+"/research.json","utf8"))}
  catch(error){if((error as NodeJS.ErrnoException).code!=="ENOENT")throw error;return []}
}

export async function assessments(rows:Candidate[], checks:Checks,folder="data") {
  const records=new Map((await entries(folder)).map(n=>[n.registration,n]));
  return new Map(rows.map(c=>[c.registration, evaluate(c,records.get(c.registration),checks.get(c.registration))]));
}

export async function saveDecision(c:Candidate,checks:Checks,input:Record<string,unknown>,actor:string,folder="data"){
  function update(rows:Entry[]){
    const index=rows.findIndex(row=>row.registration===c.registration);
    const next=decide(c,rows[index],checks.get(c.registration),input,actor);
    rows[index<0?rows.length:index]=next;
    return rows;
  }
  if(folder==="data" && remote()){
    const prior=await snapshot<Entry[]>("research");
    await put("research",update(prior?.payload??[]),prior?.revision??0);
    return;
  }
  await mkdir(folder,{recursive:true});
  const lock=folder+"/research.lock";
  await writeFile(lock,"",{flag:"wx"});
  try{
    const rows=update(await entries(folder));
    const tmp=folder+"/research."+crypto.randomUUID()+".tmp";
    await writeFile(tmp,JSON.stringify(rows,null,2),{mode:0o600});
    await rename(tmp,folder+"/research.json");
  }finally{await unlink(lock)}
}
