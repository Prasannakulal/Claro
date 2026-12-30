import Report from "./Report";
import {requireReviewer} from "../../modules/platform/access";
import {readEvents} from "../../modules/platform/db";
import {report} from "../../modules/evaluation/report";
import {eligible} from "../../modules/campaign/store";
import Header from "../Header";
import Queue from "./Queue";

export const dynamic="force-dynamic";
const money=(value:number|null)=>value===null?"—":"$"+value.toFixed(8);
export default async function Evaluation(){
  await requireReviewer();
  const [events,leads]=await Promise.all([readEvents(),eligible()]);
  const {outputs,grades,models,total,correct,failures,accuracy,operations,perLead}=report(events,leads.length);
  const distinct=new Set([...outputs.values()].map(o=>JSON.stringify([o.task,o.prompt]))).size;
  return <><Header active="Evaluation"/><main>
    <h1>AI evaluation</h1>
    <section className="stats">
      <div className="progress"><svg width="54" height="54" viewBox="0 0 54 54" aria-hidden="true">
        <circle cx="27" cy="27" r="23" stroke="#eeeef0" strokeWidth="5" fill="none"/>
        <circle cx="27" cy="27" r="23" stroke="var(--red)" strokeWidth="5" fill="none" pathLength="25" strokeDasharray={Math.min(25,grades.size)+" 25"} transform="rotate(-90 27 27)"/>
      </svg><div><small>Review target</small><h3>{grades.size} <em>/ 25</em></h3></div></div>
      <div><small>Correct answers</small><h3>{correct} <em>/ {grades.size}</em></h3></div>
      <div><small>Accuracy</small><h3>{accuracy===null?"—":(100*accuracy).toFixed(1)+"%"}</h3></div>
      <div><small>Estimated spend</small><h3>{total.calls>total.unknown?"$"+total.usd.toFixed(5):"—"}</h3></div>
    </section>
    <p>{outputs.size} outputs across {distinct} distinct prompts. Grade each response on its own merits.</p>
    <Report graded={grades.size} correct={correct} leads={leads.length} perLead={money(perLead)}
      total={money(total.calls>total.unknown?total.usd:null)} unknown={total.unknown}
      distinct={new Set([...grades.keys()].map(id=>JSON.stringify([outputs.get(id)?.task,outputs.get(id)?.prompt]))).size}
      mistakes={[...grades.values()].filter(g=>!g.correct).map(g=>({id:g.id,task:outputs.get(g.id)!.task,note:g.note}))}/>
    {outputs.size?<Queue items={[...outputs.values()].map(o=>({...o,grade:grades.get(o.id)}))}/>:<article className="empty">No model responses available yet.</article>}
    <details className="footnote"><summary>Usage and cost breakdown</summary>
      <article className="scroll"><table><thead><tr><th>Model</th><th>Responses</th><th>Input tokens</th><th>Output tokens</th><th>Missing usage</th><th>Known cost</th></tr></thead>
      <tbody>{[...models,["All models",total] as const].map(([name,row])=><tr key={name}><td>{name}</td><td>{row.calls}</td><td>{row.input}</td><td>{row.output}</td><td>{row.unknown}</td><td>{money(row.calls>row.unknown?row.usd:null)}</td></tr>)}</tbody></table></article>
      <p>Estimated operating cost per eligible supplier <strong>{money(perLead)}</strong> · {leads.length} eligible suppliers · {operations.calls} app responses. Excludes evaluations and connectivity checks.</p>
      <p>Based on usage recorded here. Unmetered calls are excluded. {failures} error events recorded.</p>
    </details>
  </main></>;
}
