import {authorize} from "../../../modules/platform/access";
import {assessments} from "../../../modules/analyst/store";
import {refresh} from "../../../modules/scout/refresh";
import {audit} from "../../../modules/platform/db";
import {primaryFirst} from "../../../modules/ai/fallback";
import { models,plan,mentionsDistrict } from "../../../modules/ai/planner";
import { searchDirectory } from "../../../modules/ai/scout";
import { review,latestChecks } from "../../../modules/scout/review";

let busy = false;
export async function POST(req:Request) {
  const actor=await authorize(req);
  if(!actor)return Response.json({error:"Sign in again to continue."},{status:403});
  const {goal,live} = await req.json().catch(()=>null) ?? {};
  if (typeof goal!=="string" || !goal.trim() || goal.length>500)
    return Response.json({error:"Enter a goal up to 500 characters."},{status:400});
  let model:string=models.groq.id;
  if (busy) return Response.json({error:"A run is in progress."},{status:429});
  busy=true;
  const start = Date.now();
  const runId = crypto.randomUUID();
  async function log(step:string,details:object) {
    await audit({actor,runId,at:new Date().toISOString(),
      model,elapsedMs:Date.now()-start,step,...details});
  }
  try {

    await log("start",{});
    const routed=await primaryFirst((provider,key)=>plan(provider,goal,key),async reason=>{
      await log("fallback",{reason});
      model=models.gemini.id;
    });
    const {query,metering}=routed.result;
    await log("plan",{query,metering});
    if (!query) return Response.json({error:"No valid search. Try 1–50 solar installers in Hyderabad or Medchal-Malkajgiri."},{status:422});
    if(!mentionsDistrict(goal,query.district)){
      await log("district_required",{});
      return Response.json({error:"Please name your district in the goal. Choose Hyderabad or Medchal-Malkajgiri."},{status:422});
    }
    let [directory,checks] = await Promise.all([review(),latestChecks()]);
    let steps:Awaited<ReturnType<typeof refresh>>["steps"]=[];
    if (live==="on") {
      ({catalog:directory,checks,steps}=await refresh(query,directory,checks));
      for (const step of steps) await log("refresh",step);
    }
    const ratings = await assessments(directory.candidates,checks);
    const {matches,rows:found} = searchDirectory(directory.candidates,query,checks,ratings);
    const rows = found.map(c=>({...c,score:ratings.get(c.registration)?.total,status:ratings.get(c.registration)?.status}));
    await log("score",{assessed:ratings.size,shortlisted:rows.length});
    await log("search_directory",{query,ids:rows.map(c=>c.registration),matches,returned:rows.length,source:directory.label});
    return Response.json({runId,model,query,metering,matches,rows,steps,source:directory.label});
  } catch (e) {
    const reason = e instanceof Error && /^HTTP \d{3}$/.test(e.message) ? e.message :
      e instanceof Error && e.name==="TimeoutError" ? "timeout" : "request or storage error";
    await log("failed",{reason}).catch(()=>{});
    return Response.json({error:"Scout failed ("+reason+"). Check your connection and model configuration."},{status:502});
  } finally { busy=false; }
}
