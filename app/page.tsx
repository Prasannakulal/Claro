import {configured} from "../modules/scout/recovery";
import {requireReviewer} from "../modules/platform/access";
import Header from "./Header";
import Goal from "./Goal";
import Directory from "./Directory";
import {review,latestChecks} from "../modules/scout/review";
import {assessments} from "../modules/analyst/store";
import {directory} from "../modules/scout/tgredco";
export const dynamic="force-dynamic";
export default async function Home({searchParams}:{searchParams:Promise<{q?:string}>}){
  await requireReviewer();
  const [result,checks]=await Promise.all([review(),latestChecks()]);
  const scores=await assessments(result.candidates,checks);
  const rows=result.candidates.map(c=>{
    const a=scores.get(c.registration)!;
    return {...c,locationHint:c.serviceZone?c.serviceZone+" zone (historical)":c.locationHint==="Check district"?c.addressClues?.district??c.locationHint:c.locationHint,status:c.conflict?"Conflict":a.live||a.review?a.status:"Unchecked",score:a.total};
  }).sort((a,b)=>b.score-a.score);
  return <><Header active="Scout"/><main>

    <Goal aiEnabled={configured()}/>
    <Directory rows={rows} initial={String((await searchParams).q??"")}/>
    <details className="footnote"><summary>Directory source and import details</summary>
      <p><a href={directory} target="_blank" rel="noreferrer">{result.label} ↗</a> · {result.duplicates} duplicates merged · {result.issues.length} import issues</p>
      <div className="scroll">{result.issues.map((issue,i)=><div key={i}>{issue}</div>)}</div>
    </details>
  </main></>
}
