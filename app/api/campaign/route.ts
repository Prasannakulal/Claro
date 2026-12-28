import {learn} from "../../../modules/campaign/learn";
import {appendFile,mkdir} from "node:fs/promises";
import {eligible,commit,loadCampaign} from "../../../modules/campaign/store";
import {generate} from "../../../modules/campaign/generate";
import {budget} from "../../../modules/campaign/rules";

export async function POST(req:Request){
  const origin=req.headers.get("origin");
  if(!origin||!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)||new URL(origin).host!==req.headers.get("host")||
    !req.headers.get("content-type")?.startsWith("application/json"))return Response.json({error:"Local only"},{status:403});
  const {version,action,draft,provider}=await req.json().catch(()=>null)??{};
  if(!Number.isSafeInteger(version)||!["learn","generate","save","reject","approve"].includes(action)||
     (provider!=="gemini"&&provider!=="groq"))return Response.json({error:"Invalid request"},{status:400});
  const start=Date.now();
  await mkdir("data",{recursive:true});
  async function log(details:object){
    await appendFile("data/runs.jsonl",JSON.stringify({step:"campaign",at:new Date().toISOString(),action,version,elapsedMs:Date.now()-start,...details})+"\n",{mode:0o600});
  }
  try{
    if(action==="learn"){
      const state=await loadCampaign([]);
      if(state.version!==version)throw Error("Reload the current campaign.");
      const result=await learn(provider,state);
      await log(result);
      if(!result.advice)throw Error("No suggestion returned. Try again.");
      return Response.json(result);
    }
    const audience=await eligible();
    const result=action==="generate"?await generate(provider,audience):null;
    if(result){
      await log({model:result.source,usage:result.usage});
      if(!result.draft)throw Error("Invalid AI draft. Try again.");
    }
    const state=await commit(version,action,result?result.draft:draft,audience,result?.source);
    const total=budget(state.draft,state.audience);
    await log({status:state.status,total,recipients:audience.length});
    return Response.json({state,usage:result?.usage});
  }catch(e){
    const error=e instanceof Error && !("code" in e) && e.name==="Error"?e.message:"Unable to complete request. Check your connection or reload.";
    await log({error}).catch(()=>{});
    return Response.json({error},{status:422});
  }
}
