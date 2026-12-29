import {findInvite} from "../../../modules/onboarding/testers";
import {primaryFirst} from "../../../modules/ai/fallback";
import {shortlist} from "../../../modules/scout/shortlist";
import {authorize} from "../../../modules/platform/access";
import {learn} from "../../../modules/campaign/learn";
import {audit,searchEvent} from "../../../modules/platform/db";
import {eligible,commit,loadCampaign} from "../../../modules/campaign/store";
import {generate} from "../../../modules/campaign/generate";
import {availableMembers,budget,message,CampaignError,sameAudience,sameDraft,validate} from "../../../modules/campaign/rules";
import {problem,RequestIssue,afterCommit} from "../../../modules/platform/errors";
import {failureLabel} from "../../../modules/evaluation/retry";

export async function POST(req:Request){
  const actor=await authorize(req);
  if(!actor)return Response.json({error:"Sign in again to continue."},{status:403});
  const {version,action,draft,runId,selected,token,language,follow}=await req.json().catch(()=>null)??{};
  const prepare=action==="prepare";
  if((runId!==undefined&&typeof runId!=="string")||(prepare?!runId:!Number.isSafeInteger(version))||
    !["prepare","invitation","feedback","learn","generate","save","reject","approve"].includes(action))
    return Response.json({error:"Invalid request"},{status:400});
  const start=Date.now();
  let stage:"storage"|"provider"="storage";
  async function log(details:object){
    await audit({actor,runId,step:"campaign",at:new Date().toISOString(),action,version,elapsedMs:Date.now()-start,...details});
  }
  async function fallback(reason:string){
    stage="storage";
    await log({step:"fallback",provider:"groq",reason});
    stage="provider";
  }
  try{
    const saved=await loadCampaign([]);
    if(!prepare&&saved.version!==version)throw new RequestIssue(409,"Reload the current campaign.");
    if(action==="feedback"){
      if(saved.runId!==runId||saved.status!=="Approved")throw new RequestIssue(409,"Reload the current campaign.");
      const invites=saved.invites?.map(({token,segment,status})=>({token,segment,status}));
      return Response.json({invites},{headers:{"Cache-Control":"no-store"}});
    }
    if(action==="invitation"){
      if(saved.runId!==runId)throw new RequestIssue(409,"Reload the current campaign.");
      const invite=findInvite(saved,token);
      if(!invite||invite.status==="Joined"||invite.status==="Ignored")
        throw new RequestIssue(410,"This invitation is inactive or already answered.");
      if(!["en","te"].includes(language)||typeof follow!=="boolean")
        throw new RequestIssue(400,"Choose a language and message.");
      const copy=message(invite.segment,saved.draft[invite.segment],language==="te",follow);
      await log({segment:invite.segment,language,follow});
      return Response.json({copy,path:"/join/"+invite.token},{headers:{"Cache-Control":"no-store"}});
    }
    if(action==="learn"){
      if(saved.runId!==runId)throw new RequestIssue(409,"Reload the current campaign.");
      if(saved.status!=="Approved"||!saved.invites?.some(i=>i.status!=="Pending"))
        throw new RequestIssue(422,"Record tester feedback before requesting a suggestion.");
      stage="provider";
      const {result}=await primaryFirst(provider=>learn(provider,saved),fallback);
      stage="storage";
      await log(result);
      if(!result.advice)throw new RequestIssue(502,"No suggestion returned. Try again.");
      return Response.json(result);
    }
    if(action==="reject"){
      if(saved.runId!==runId||!saved.version)throw new RequestIssue(409,"Reload the current campaign.");
      const state=await commit(version,action,saved.draft,saved.audience,undefined,"data");
      const warning=await afterCommit(()=>log({status:state.status,recipients:state.audience.length}));
      return Response.json({state,warning});
    }
    const scope=runId===undefined?undefined:await shortlist(runId);
    if(runId!==undefined&&!scope)throw new RequestIssue(404,"Search unavailable. Run Scout again.");
    const qualified=availableMembers(saved,await eligible(scope));
    let audience=qualified;
    if(!prepare&&action!=="reject"&&selected!==undefined){
      if(!Array.isArray(selected)||selected.some(id=>typeof id!=="string")||new Set(selected).size!==selected.length)
        throw new RequestIssue(400,"Invalid recipient selection.");
      audience=qualified.filter(m=>selected.includes(m.id));
      if(audience.length!==selected.length)throw new RequestIssue(409,"Supplier evidence changed. Reload the campaign.");
    }
    if(!audience.length&&action!=="reject")
      throw new RequestIssue(422,"No eligible recipients yet. Review evidence in Analyst.");
    let source:string|undefined,usage;
    let raw=draft;
    if(prepare||action==="generate"){
      stage="provider";
      const {result}=await primaryFirst(provider=>generate(provider,audience,fetch,saved),fallback);
      stage="storage";
      source=result.source;
      usage=result.usage;
      await log({model:source,usage,feedbackRounds:result.feedbackRounds,recovery:result.recovery});
      try{raw=validate(result.draft,audience)}
      catch{throw new RequestIssue(502,"AI draft failed the language, copy or budget checks. Retry or edit the template.")}
      if(prepare){
        await log({step:"campaign_preview",draft:raw,model:source,audience});
        return Response.json({model:source,count:audience.length,usage});
      }
    }else if(action==="save"&&runId&&saved.runId!==runId){
      const preview=await searchEvent(runId,"campaign_preview");
      if(preview&&sameAudience(preview.audience,audience))
        source=preview.model+(sameDraft(preview.draft,validate(raw,audience))?"":" · edited");
    }
    const state=await commit(version,action,raw,audience,source,"data",scope);
    const warning=await afterCommit(()=>log({status:state.status,total:budget(state.draft,state.audience),recipients:state.audience.length}));
    return Response.json({state,usage,warning});
  }catch(e){
    const issue=e instanceof CampaignError?new RequestIssue(/^(Save |Audience changed)/.test(e.message)?409:422,e.message):e;
    const response=problem(issue,stage);
    await log({error:stage==="provider"?failureLabel(e):"Campaign request failed",status:response.status}).catch(()=>{});
    return response;
  }
}
