import {authorize} from "../../../modules/platform/access";
import {assessments} from "../../../modules/analyst/store";
import {refresh} from "../../../modules/scout/refresh";
import {audit} from "../../../modules/platform/db";
import {primaryFirst,outage} from "../../../modules/ai/fallback";
import {models,plan,mentionsDistrict} from "../../../modules/ai/planner";
import {searchDirectory} from "../../../modules/ai/scout";
import {review,latestChecks} from "../../../modules/scout/review";
import {configured,example,directoryPlan,goalIssue,failure,type Stage} from "../../../modules/scout/recovery";

let busy=false;
export async function POST(req:Request){
  const runId=crypto.randomUUID(),start=Date.now();
  function problem(status:number,code:string,error:string){
    return Response.json({code,error,runId},{status});
  }
  let actor:Awaited<ReturnType<typeof authorize>>;
  try{actor=await authorize(req)}
  catch(e){const f=failure("session",e);return problem(f.status,f.code,f.message)}
  if(!actor)return problem(403,"AUTH","Your session expired. Sign in again to continue.");
  const {goal,live}=await req.json().catch(()=>null)??{};
  if(typeof goal!=="string")return problem(400,"INPUT","Enter a search goal.");
  const issue=goalIssue(goal);
  if(issue)return problem(422,"INPUT",issue);
  if(busy)return problem(429,"BUSY","Another search is running. Wait for it to finish and retry.");
  busy=true;
  let stage:Stage="save";
  let model:string|undefined;
  async function log(step:string,details:object){
    const prior=stage;
    stage="save";
    await audit({actor,runId,at:new Date().toISOString(),model,elapsedMs:Date.now()-start,step,...details});
    stage=prior;
  }
  try{
    await log("start",{});
    stage="planning";
    let query=null,metering=null;
    let notice="";
    if(configured()){
      model=models.groq.id;
      try{
        const routed=await primaryFirst((provider,key)=>plan(provider,goal,key),async reason=>{
          await log("fallback",{reason});
          model=models.gemini.id;
        });
        ({query,metering}=routed.result);
      }catch(e){
        if(stage!=="planning"||!outage(e))throw e;
        const f=failure("planning",e);
        await log("provider_error",{error:f.code});
        if(!directoryPlan(goal))return problem(f.status,f.code,f.message+" For a directory search, try “"+example+"”.");
        notice=f.message.split(". ")[0]+".";
      }
    }else notice="AI planning is disabled.";
    if(notice){
      model=undefined;
      query=directoryPlan(goal);
      if(!query){
        await log("unsupported_directory_goal",{});
        return problem(422,"INPUT",notice+" Use a district and count, for example “"+example+"”.");
      }
      await log("directory_plan",{query});
    }else{
      await log("plan",{query,metering});
      if(!query)return problem(422,"INPUT","Try a single district and 1–50 solar installers, for example “"+example+"”.");
    }
    if(!mentionsDistrict(goal,query.district)){
      await log("district_required",{});
      return problem(422,"INPUT","The planned district didn’t match your goal. Please name one district.");
    }
    stage="directory";
    let [directory,checks]=await Promise.all([review(),latestChecks()]);
    let steps:Awaited<ReturnType<typeof refresh>>["steps"]=[];
    if(live==="on"){
      ({catalog:directory,checks,steps}=await refresh(query,directory,checks));
      for(const step of steps)await log("refresh",step);
    }
    if(!directory.candidates.length)throw Error("Empty directory");
    const ratings=await assessments(directory.candidates,checks);
    const {matches,rows:found}=searchDirectory(directory.candidates,query,checks,ratings);
    const rows=found.map(c=>({...c,score:ratings.get(c.registration)?.total,status:ratings.get(c.registration)?.status}));
    await log("score",{assessed:ratings.size,shortlisted:rows.length});
    await log("search_directory",{query,ids:rows.map(c=>c.registration),matches,returned:rows.length,source:directory.label});
    return Response.json({runId,model,notice,query,metering,matches,rows,steps,source:directory.label});
  }catch(e){
    const f=failure(stage,e);
    await log("failed",{stage,reason:f.code}).catch(()=>{});
    return problem(f.status,f.code,f.message);
  }finally{busy=false}
}
