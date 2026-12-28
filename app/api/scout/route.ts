import {authorize} from "../../../modules/platform/access";
import {assessments} from "../../../modules/analyst/store";
import {refresh} from "../../../modules/scout/refresh";
import {audit} from "../../../modules/platform/db";
import { models,plan,keyIssue,mentionsDistrict } from "../../../modules/ai/planner";
import { searchDirectory } from "../../../modules/ai/scout";
import { review,latestChecks } from "../../../modules/scout/review";

let busy = false;
export async function POST(req:Request) {
  const actor=await authorize(req);
  if(!actor)return Response.json({error:"Sign in again to continue."},{status:403});
  const {provider,goal,live} = await req.json().catch(()=>null) ?? {};
  if ((provider!=="groq" && provider!=="gemini") || typeof goal!=="string" || !goal.trim() || goal.length>500)
    return Response.json({error:"Choose a provider and enter a goal up to 500 characters."},{status:400});
  const model = models[provider as keyof typeof models];
  const key = process.env[model.key]?.trim();
  if (!key) return Response.json({error:"Set "+model.key+" in .env.local and restart Next.js."},{status:503});
  const issue = keyIssue(provider,key);
  if (issue) return Response.json({error:issue},{status:503});
  if (busy) return Response.json({error:"A run is in progress."},{status:429});
  busy=true;
  const start = Date.now();
  const runId = crypto.randomUUID();
  async function log(step:string,details:object) {
    await audit({actor,runId,at:new Date().toISOString(),
      model:model.id,elapsedMs:Date.now()-start,step,...details});
  }
  try {

    await log("start",{});
    const {query,metering} = await plan(provider,goal,key);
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
    return Response.json({runId,model:model.id,query,metering,matches,rows,steps,source:directory.label});
  } catch (e) {
    const reason = e instanceof Error && /^HTTP \d{3}$/.test(e.message) ? e.message :
      e instanceof Error && e.name==="TimeoutError" ? "timeout" : "request or storage error";
    await log("failed",{reason}).catch(()=>{});
    return Response.json({error:"Scout failed ("+reason+"). Check the selected provider or try the other one."},{status:502});
  } finally { busy=false; }
}
