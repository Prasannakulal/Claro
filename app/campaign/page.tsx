import {eligible,loadCampaign} from "../../modules/campaign/store";
import Editor from "./Editor";
export const dynamic="force-dynamic";
export default async function Campaign(){
  const audience=await eligible();
  const state=await loadCampaign(audience);
  return <><header><strong>Engineer Network</strong><a href="/analyst">← Analyst</a></header>
    <main><small>03 &nbsp; / &nbsp; CAMPAIGN MANAGER</small><h1>Campaign review</h1>
      <p>Only strong evidence matches enter the proposed audience. Each business represents one potential enrolment. Approval records your decision locally. No messages are sent.</p>
      <Editor initial={state} eligible={audience}/>
    </main></>;
}
