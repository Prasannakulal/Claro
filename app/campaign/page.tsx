import {searchEvent} from "../../modules/platform/db";
import {configured} from "../../modules/scout/recovery";
import {requireReviewer} from "../../modules/platform/access";
import Header from "../Header";
import {eligible,loadCampaign} from "../../modules/campaign/store";
import {shortlist} from "../../modules/scout/shortlist";
import {starter,availableMembers,sameAudience,type State} from "../../modules/campaign/rules";
import Revoke from "./Revoke";
import Editor from "./Editor";
export const dynamic="force-dynamic";
export default async function Campaign({searchParams}:{searchParams:Promise<{run?:string}>}){
  await requireReviewer();
  const saved=await loadCampaign([]);
  const run=(await searchParams).run??saved.runId;
  const scope=run===undefined?undefined:await shortlist(run).catch(()=>undefined);
  const rawAudience=run!==undefined&&!scope?null:await eligible(scope).catch(()=>null);
  if(!rawAudience)return <><Header active="Campaign"/><main>
    <h1>Campaign review unavailable</h1>
    <p>Couldn’t load the shortlist or supplier evidence. Reload to try again or <a href="/">run Scout again</a>.</p>
    {saved.status==="Approved"&&(saved.runId===run?
      <Revoke runId={saved.runId} version={saved.version}/>:<a href="/campaign">Return to the approved campaign</a>)}
  </main></>;
  saved.invites=saved.invites?.map(({token,status,segment})=>({token,status,segment}));
  const switching=saved.runId!==run;
  const audience=availableMembers(saved,rawAudience,switching);
  const skippedCount=rawAudience.length-audience.length;
  const candidate=switching&&run?await searchEvent(run,"campaign_preview"):undefined;
  const preview=candidate&&sameAudience(candidate.audience,audience)?candidate:undefined;
  const state:State=switching?{version:saved.version,runId:run,status:"Draft",source:preview?.model??"Starter template",draft:preview?.draft??starter,updated:"",audience}:
    saved.version?saved:{...saved,audience};
  return <><Header active="Campaign" run={scope?.runId}/>
    <main><h1>Campaign review</h1>
      <p>The proposed audience includes current strong matches. Rejected suppliers and unresolved reviews are excluded. Approval creates tester links and sends no messages.</p>
      {scope&&<p>{scope.query.district} · {audience.length} eligible out of {scope.ids.length} shortlisted.{skippedCount>0?` (${skippedCount} already joined or opted out)`:""}</p>}
      {!audience.length&&<p>No suppliers qualify yet. <a href={run?"/analyst?run="+run:"/analyst"}>Review suppliers in Analyst</a></p>}
      {(!audience.length&&(switching||!saved.version))?null:
        <Editor aiEnabled={configured()} key={run} initial={state} eligible={audience} switching={switching}/>}
    </main></>;
}
