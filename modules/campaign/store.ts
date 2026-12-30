import {selectRows,type Shortlist} from "../scout/shortlist.ts";
import {remote,snapshot,put,readData} from "../platform/db.ts";
import {invitations,record,outcomes} from "../onboarding/testers.ts";
import {mkdir,readFile,writeFile,rename,unlink} from "node:fs/promises";
import {review,latestChecks} from "../scout/review.ts";
import {assessments} from "../analyst/store.ts";
import {starter,transition,CampaignError,type State,type Member,type Draft} from "./rules.ts";

export async function eligible(scope?:Shortlist){
  const [directory,checks]=await Promise.all([review(),latestChecks()]);
  const scores=await assessments(directory.candidates,checks);
  const members:Member[]=[];
  for(const c of selectRows(directory.candidates,scope)){
    const a=scores.get(c.registration)!;
    if(a.proposed && (a.service==="install"||a.service==="epc"))
      members.push({id:c.registration,name:c.name,segment:a.service});
  }
  return members;
}

export async function loadCampaign(audience:Member[],folder="data"):Promise<State>{
  try{return JSON.parse(folder==="data"&&remote()?await readData("campaign"):await readFile(folder+"/campaign.json","utf8"))}
  catch(error){
    if((error as NodeJS.ErrnoException).code!=="ENOENT")throw error;
    return {version:0,status:"Draft",draft:starter,source:"Starter template",updated:"",audience};
  }
}

export async function commit(version:number,action:string,raw:Draft,audience:Member[],source?:string,folder="data",scope?:Shortlist){
  return change(folder,current=>{
    if(version!==current.version)throw Error("Stale draft. Reload before editing.");
    if(action!=="reject"&&current.runId!==scope?.runId){
      if(!scope||!["generate","save"].includes(action))throw new CampaignError("Save this shortlist as a new draft first.");
      source??="Starter template";
    }
    const state=transition(current,action,raw,audience,source);
    const history=[...(current.history??[])];
    if(current.status==="Approved"&&current.invites?.length){
      history.push({version:current.version,updated:current.updated,counts:outcomes(current),
        install:current.draft.install.reward,epc:current.draft.epc.reward});
    }
    if(history.length)state.history=history;
    if(action==="reject")state.runId=current.runId;
    else if(scope)state.runId=scope.runId;
    if(action==="approve")state.invites=invitations(state);
    return state;
  });
}

export async function respond(token:string,event:string,district:string,skill:string,consent:boolean,folder="data"){
  return change(folder,current=>{
    record(current,token,event,district,skill,consent);
    return current;
  });
}

async function change(folder:string,update:(state:State)=>State){
  if(folder==="data"&&remote()){
    const previous=await snapshot<State>("campaign");
    const state=update(previous?.payload??{version:0,status:"Draft",draft:starter,source:"Starter template",updated:"",audience:[]});
    await put("campaign",state,previous?.revision??0);
    return state;
  }
  await mkdir(folder,{recursive:true});
  const lock=folder+"/campaign.lock";
  await writeFile(lock,"",{flag:"wx"});
  try{
    const current=await loadCampaign([],folder);
    const state=update(current);
    await writeFile(folder+"/campaign.tmp",JSON.stringify(state),{mode:0o600});
    await rename(folder+"/campaign.tmp",folder+"/campaign.json");
    return state;
  }finally{await unlink(lock)}
}
