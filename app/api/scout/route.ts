import {authorize} from "../../../modules/platform/access";
import {runWorkflow} from "../../../modules/orchestrator/workflow";
import {audit} from "../../../modules/platform/db";
import {primaryFirst,outage} from "../../../modules/ai/fallback";
import {enrichPlan,models,plan,mentionsDistrict} from "../../../modules/ai/planner";
import {configured,example,directoryPlan,goalIssue,failure,type Stage} from "../../../modules/scout/recovery";

let busy=false;
export async function POST(req:Request){
  if(req.headers.get("accept")!=="application/x-ndjson")return execute(req);
  const encoder=new TextEncoder();
  const stream=new ReadableStream({
    async start(controller){
      const send=(event:object)=>{
        if(!req.signal.aborted && controller.desiredSize!==null)
          controller.enqueue(encoder.encode(JSON.stringify(event)+"\n"));
      };
      try{
        const result=await execute(req,send);
        send({result:await result.json(),status:result.status});
      }catch{send({status:503,result:{error:"Search interrupted. Retry to resume from saved evidence."}})}
      finally{if(controller.desiredSize!==null)controller.close()}
    }
  });
  return new Response(stream,{headers:{"Content-Type":"application/x-ndjson","Cache-Control":"no-store"}});
}

async function execute(req:Request,progress:(event:object)=>void=()=>{}){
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
    progress({step,runId,...details});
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
      await log("directory_plan",{query:enrichPlan(query)});
    }else{
      await log("plan",{query:query?enrichPlan(query):null,metering});
      if(!query)return problem(422,"INPUT","Try a single district and 1–50 solar installers, for example “"+example+"”.");
    }
    const requested=directoryPlan(goal);
    if(requested && requested.count!==query.count){
      await log("count_correction",{planned:query.count,requested:requested.count});
      query={...query,count:requested.count};
    }
    if(!mentionsDistrict(goal,query.district)){
      await log("district_required",{});
      return problem(422,"INPUT","The planned district didn’t match your goal. Please name one district.");
    }
    stage="directory";
    const result=await runWorkflow(query,live==="on",log,undefined,!!model);
    return Response.json({runId,model,notice,metering,...result});
  }catch(e){
    const f=failure(stage,e);
    await log("failed",{stage,reason:f.code}).catch(()=>{});
    return problem(f.status,f.code,f.message);
  }finally{busy=false}
}
