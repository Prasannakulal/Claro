import {primaryFirst} from "../../../modules/ai/fallback";
import {shortlist} from "../../../modules/scout/shortlist";
import {authorize} from "../../../modules/platform/access";
import {learn} from "../../../modules/campaign/learn";
import {audit} from "../../../modules/platform/db";
import {eligible,commit,loadCampaign} from "../../../modules/campaign/store";
import {generate} from "../../../modules/campaign/generate";
import {budget} from "../../../modules/campaign/rules";

export async function POST(req:Request){
  const actor=await authorize(req);
  if(!actor)return Response.json({error:"Sign in again to continue."},{status:403});
  const {version,action,draft,runId}=await req.json().catch(()=>null)??{};
  if((runId!==undefined&&typeof runId!=="string")||!Number.isSafeInteger(version)||!["learn","generate","save","reject","approve"].includes(action))return Response.json({error:"Invalid request"},{status:400});
  const start=Date.now();

  async function log(details:object){
    await audit({actor,runId,step:"campaign",at:new Date().toISOString(),action,version,elapsedMs:Date.now()-start,...details});
  }
  const fallback=(reason:string)=>log({step:"fallback",provider:"groq",reason});
  try{
    if(action==="learn"){
      const state=await loadCampaign([]);
      if(state.version!==version||state.runId!==runId)throw Error("Reload the current campaign.");
      const {result}=await primaryFirst(provider=>learn(provider,state),fallback);
      await log(result);
      if(!result.advice)throw Error("No suggestion returned. Try again.");
      return Response.json(result);
    }
    const scope=runId===undefined?undefined:await shortlist(runId);
    if(runId!==undefined&&!scope)throw Error("Search unavailable. Run Scout again.");
    const audience=await eligible(scope);
    if(scope&&!audience.length&&action!=="reject")throw Error("No eligible suppliers in this search.");
    const result=action==="generate"?(await primaryFirst(provider=>generate(provider,audience),fallback)).result:null;
    if(result){
      await log({model:result.source,usage:result.usage});
      if(!result.draft)throw Error("Invalid AI draft. Try again.");
    }
    const state=await commit(version,action,result?result.draft:draft,audience,result?.source,"data",scope);
    const total=budget(state.draft,state.audience);
    await log({status:state.status,total,recipients:audience.length});
    return Response.json({state,usage:result?.usage});
  }catch(e){
    const error=e instanceof Error && !("code" in e) && e.name==="Error"?e.message:"Unable to complete request. Check your connection or reload.";
    await log({error}).catch(()=>{});
    return Response.json({error},{status:422});
  }
}
