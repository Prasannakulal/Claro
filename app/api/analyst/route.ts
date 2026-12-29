import {problem} from "../../../modules/platform/errors";
import {authorize} from "../../../modules/platform/access";
import {audit} from "../../../modules/platform/db";
import {review,latestChecks} from "../../../modules/scout/review";
import {assessments} from "../../../modules/analyst/store";
import {advise} from "../../../modules/analyst/advisor";
import {primaryFirst} from "../../../modules/ai/fallback";
import {models} from "../../../modules/ai/planner";

export async function POST(req:Request){
  try{return await handle(req)}
  catch(error){return problem(error)}
}

async function handle(req:Request){
  const actor=await authorize(req);
  if(!actor)return Response.json({error:"Sign in again to continue."},{status:403});
  const {ids}=await req.json().catch(()=>null)??{};
  if(!Array.isArray(ids)||!ids.length||ids.length>25||new Set(ids).size!==ids.length) return Response.json({error:"Invalid selection"},{status:400});
  let model:string=models.groq.id;
  const ratings=await assessments((await review()).candidates,await latestChecks());
  const rows=[...ratings].filter(([id,r])=>ids.includes(id)&&(r.review||r.live));
  if(rows.length!==ids.length)return Response.json({error:"Evidence changed. Refresh the page."},{status:409});

  const start=Date.now();
  async function log(details:object){
    await audit({actor,step:"analyst",at:new Date().toISOString(),model,ids,elapsedMs:Date.now()-start,...details});
  }
  let stage:"storage"|"provider"="provider";
  try{
    const {result}=await primaryFirst((provider,key)=>advise(provider,key,rows),async reason=>{
      stage="storage";
      await log({step:"fallback",reason});
      model=models.gemini.id;
      stage="provider";
    });
    stage="storage";
    await log(result);
    if(result.suggestions)return Response.json({...result,model});
  }catch(e){
    await log({error:e instanceof Error && /^HTTP \d+$/.test(e.message)?e.message:"Provider unavailable"}).catch(()=>{});
    return problem(e,stage);
  }
  return Response.json({error:"No validated advice returned. Scores are unchanged."},{status:502});
}
