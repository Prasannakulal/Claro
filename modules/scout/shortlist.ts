import {inDistrict} from "../ai/scout.ts";
import {searchEvent} from "../platform/db.ts";
import {validate,type Plan} from "../ai/planner.ts";
import type {Candidate} from "./tgredco.ts";

export type Shortlist={runId:string;query:Plan;ids:string[]};

export async function shortlist(runId:string,lookup=searchEvent):Promise<Shortlist|undefined>{
  const event=await lookup(runId);
  if(!event || event.runId!==runId || event.step!=="search_directory")return;
  const ids=event.ids;
  let query:Plan;
  try{query=validate({name:"search_directory",arguments:JSON.stringify(event.query)})}
  catch{return}
  if(!Array.isArray(ids)||ids.length!==event.returned||ids.length>query.count||
    new Set(ids).size!==ids.length||ids.some(id=>typeof id!=="string"||!/^(?:TSRE\d{6,}|OSM-(?:NODE|WAY|RELATION)-\d+|[A-Z]{2,6}-[a-f0-9]{20}|PDF2-\d+-\d+|(?!TSRE)[A-Z]{2,6}\d{4,})$/.test(id)))return;
  return {runId,query,ids};
}

export function selectRows(rows:Candidate[],scope?:Shortlist){
  if(!scope)return rows;
  const byId=new Map(rows.map(c=>[c.registration,c]));
  return scope.ids.flatMap(id=>{
    const c=byId.get(id);
    return c && inDistrict(c,scope.query.district)?[c]:[];
  });
}
