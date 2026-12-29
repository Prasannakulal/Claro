import {configured} from "../../modules/scout/recovery";
import {requireReviewer} from "../../modules/platform/access";
import Header from "../Header";
import {eligible,loadCampaign} from "../../modules/campaign/store";
import {shortlist} from "../../modules/scout/shortlist";
import {starter,type State} from "../../modules/campaign/rules";
import Editor from "./Editor";
export const dynamic="force-dynamic";
export default async function Campaign({searchParams}:{searchParams:Promise<{run?:string}>}){
  await requireReviewer();
  const saved=await loadCampaign([]);
  const run=(await searchParams).run??saved.runId;
  const scope=run===undefined?undefined:await shortlist(run);
  if(run!==undefined&&!scope)return <main>Search unavailable. <a href="/">Run Scout again</a></main>;
  const rawAudience=await eligible(scope);
  const suppressed=new Set(saved.suppressed??[]);
  const audience=rawAudience.filter(m=>!suppressed.has(m.id));
  const skippedCount=rawAudience.length-audience.length;
  const switching=saved.runId!==run;
  const state:State=switching?{version:saved.version,runId:run,status:"Draft",source:"Starter template",draft:starter,updated:"",audience}:
    saved.version?saved:{...saved,audience};
  return <><Header active="Campaign" run={scope?.runId}/>
    <main><h1>Campaign review</h1>
      <p>Only suppliers approved in Analyst with strong evidence qualify. Approval creates tester links and sends no messages.</p>
      {scope&&<p>{scope.query.district} · {audience.length} eligible out of {scope.ids.length} shortlisted.{skippedCount>0?` (${skippedCount} already joined or opted out)`:""}</p>}
      {!audience.length&&<p>No approved suppliers qualify yet. <a href={run?"/analyst?run="+run:"/analyst"}>Review suppliers in Analyst</a></p>}
      {(!audience.length&&(switching||!saved.version))?null:
        <Editor aiEnabled={configured()} key={run} initial={state} eligible={audience} switching={switching}/>}
    </main></>;
}
