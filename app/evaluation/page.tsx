import {requireReviewer} from "../../modules/platform/access";
import {readEvents} from "../../modules/platform/db";
import {report} from "../../modules/evaluation/report";
import {eligible} from "../../modules/campaign/store";
import Signout from "../Signout";
import Mark from "./Mark";

export const dynamic="force-dynamic";
const money=(value:number|null)=>value===null?"Unavailable":"$"+value.toFixed(8);
export default async function Evaluation(){
  await requireReviewer();
  const [events,leads]=await Promise.all([readEvents(),eligible()]);
  const {outputs,grades,models,total,correct,failures,accuracy,operations,perLead}=report(events,leads.length);
  const pending=[...outputs.values()].filter(o=>!grades.has(o.id));
  const reviewed=[...outputs.values()].filter(o=>grades.has(o.id));
  return <><header><strong>Engineer Network</strong><a href="/">← Scout</a><Signout/></header>
    <main><small>QUALITY REVIEW</small><h1>AI review and cost</h1>
      <p>Check each answer against the original task and evidence. Each decision needs a reason. Updating a decision replaces its score.</p>
      <section>
        <div><small>HAND-CHECKED</small><h3>{grades.size} / 25 minimum</h3></div>
        <div><small>CORRECT</small><h3>{correct} of {grades.size}</h3></div>
        <div><small>ACCURACY</small><h3>{accuracy===null?"Pending":(100*accuracy).toFixed(1)+"%"}</h3></div>
        <div><small>REMAINING OUTPUTS</small><h3>{pending.length}</h3></div>
      </section>
      {grades.size<25&&<p className="flag">{25-grades.size} more hand checks needed. Unreviewed answers and provider failures do not count.</p>}
      <h2>Estimated model spend</h2>
      <article><table><thead><tr><th>Model</th><th>Responses</th><th>Input tokens</th><th>Output tokens</th><th>Missing usage</th><th>Known cost</th></tr></thead>
      <tbody>{[...models,["All models",total] as const].map(([name,row])=><tr key={name}><td>{name}</td><td>{row.calls}</td><td>{row.input}</td><td>{row.output}</td><td>{row.unknown}</td><td>{money(row.calls>row.unknown?row.usd:null)}</td></tr>)}</tbody></table></article>
      <p>Estimated app cost per strong match <strong>{money(perLead)}</strong> across {leads.length} currently eligible suppliers. This uses {operations.calls} app responses and excludes evaluation and connectivity checks. Strong evidence does not establish availability.</p>
      <p>Includes recorded usage in this environment only. {failures} error events. Calls with missing usage are excluded from the dollar estimates. Reconcile with provider invoices before submission.</p>
      <h2>Review queue</h2>
      {!outputs.size&&<div className="planner">No live outputs yet. Run <strong>npm run evaluate</strong> in the same environment as this app, then refresh.</div>}
      {!!outputs.size&&!pending.length&&<p>All available answers have been checked.</p>}
      {[...pending,...reviewed].map(o=>{
        const grade=grades.get(o.id);
        return <details className="sample" key={o.id+"-"+(grade?.at??"pending")}>
          <summary>{o.task} · {o.model} · {o.id} · {grade?(grade.correct?"Correct":"Incorrect"):"Pending"}</summary>
          <h3>{o.prompt}</h3>
          {o.task==="Analyst"&&<a target="_blank" rel="noreferrer" href={"/analyst?q="+encodeURIComponent(o.prompt.split(" ")[0])}>Inspect evidence ↗</a>}
          <p>{o.rubric}</p><pre>{o.answer}</pre>
          <small>{o.elapsedMs} ms · {o.at}</small>
          {grade&&<p>Saved reason · {grade.note}</p>}
          <Mark id={o.id} grade={grade}/>
        </details>;
      })}
    </main></>;
}
