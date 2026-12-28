import {requireReviewer} from "../../modules/platform/access";
import Signout from "../../app/Signout";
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
  const audience=await eligible(scope);
  const switching=saved.runId!==run;
  const state:State=switching?{version:saved.version,runId:run,status:"Draft",source:"Starter template",draft:starter,updated:"",audience}:
    saved.version?saved:{...saved,audience};
  return <><header><strong>Engineer Network</strong><a href={scope?"/analyst?run="+scope.runId:"/analyst"}>← Analyst</a><Signout/></header>
    <main><small>03 &nbsp; / &nbsp; CAMPAIGN MANAGER</small><h1>Campaign review</h1>
      <p>Only strong evidence matches enter the proposed audience. Each business represents one potential enrolment. Approval records your decision. No messages are sent.</p>
      {scope&&<p>{scope.query.district} · {audience.length} eligible out of {scope.ids.length} shortlisted.</p>}
      {scope&&!audience.length&&switching?<p>No strong matches in this search. <a href="/">Return to Scout</a></p>:
        <Editor key={run} initial={state} eligible={audience} switching={switching}/>}
    </main></>;
}
