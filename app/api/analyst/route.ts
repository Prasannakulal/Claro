import {appendFile,mkdir} from "node:fs/promises";
import {review,latestChecks} from "../../../modules/scout/review";
import {assessments} from "../../../modules/analyst/store";
import {advise} from "../../../modules/analyst/advisor";
import {models,keyIssue,type Provider} from "../../../modules/ai/planner";

export async function POST(req:Request){
  const origin=req.headers.get("origin");
  if(!origin||!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)||new URL(origin).host!==req.headers.get("host")||
    !req.headers.get("content-type")?.startsWith("application/json")) return Response.json({error:"Local only"},{status:403});
  const {ids,provider}=await req.json().catch(()=>null)??{};
  if(!Array.isArray(ids)||!ids.length||ids.length>25||new Set(ids).size!==ids.length||
    (provider!=="gemini"&&provider!=="groq")) return Response.json({error:"Invalid selection"},{status:400});
  const model=models[provider as Provider];
  const key=process.env[model.key]?.trim()||"";
  const issue=keyIssue(provider,key);
  if(issue)return Response.json({error:issue},{status:503});
  const ratings=await assessments((await review()).candidates,await latestChecks());
  const rows=[...ratings].filter(([id,r])=>ids.includes(id)&&(r.review||r.live));
  if(rows.length!==ids.length)return Response.json({error:"Evidence changed. Refresh the page."},{status:409});
  await mkdir("data",{recursive:true});
  const start=Date.now();
  async function log(details:object){
    await appendFile("data/runs.jsonl",JSON.stringify({step:"analyst",at:new Date().toISOString(),model:model.id,ids,elapsedMs:Date.now()-start,...details})+"\n",{mode:0o600});
  }
  try{
    const result=await advise(provider,key,rows);
    await log(result);
    if(result.suggestions)return Response.json(result);
  }catch(e){
    await log({error:e instanceof Error && /^HTTP \d+$/.test(e.message)?e.message:"Provider unavailable"}).catch(()=>{});
  }
  return Response.json({error:"No validated advice returned. Scores are unchanged."},{status:502});
}
