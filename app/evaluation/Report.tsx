"use client";
import {useState} from "react";

type Mistake={id:string;task:string;note:string};
type Props={graded:number;correct:number;distinct:number;mistakes:Mistake[];total:string;unknown:number;leads:number;perLead:string};

export default function Report({graded,correct,distinct,mistakes,total,unknown,leads,perLead}:Props){
  const [id,select]=useState("");
  const [impact,describe]=useState("");
  const worst=mistakes.find(item=>item.id===id);
  const ready=graded>=25 && (!mistakes.length || (worst&&impact.trim().length>=10));
  return <details className="footnote report">
    <summary>Prepare one-page AI report</summary>
    {graded<25&&<p>Grade {25-graded} more responses to finish the hand check.</p>}
    {mistakes.length>0&&<div className="report-controls">
      <label>Most consequential error<select value={id} onChange={event=>{select(event.target.value);describe("")}}>
        <option value="">Choose a reviewed mistake</option>
        {mistakes.map(m=><option key={m.id} value={m.id}>{m.task} · {m.id} · {m.note.slice(0,70)}</option>)}
      </select></label>
      <label>Impact and safeguard<textarea maxLength={400} value={impact} onChange={event=>describe(event.target.value)}/></label>
      <small>Print before leaving. These two selections stay in this tab.</small>
    </div>}
    <button disabled={!ready} onClick={()=>window.print()}>Print or save as PDF</button>
    <article className="report-page">
      <h1>Engineer Network · AI report</h1>
      <h2>Hand evaluation</h2>
      <p>{correct} correct out of {graded} reviewed outputs across {distinct} distinct prompts.
        {graded>0?" Accuracy was "+(100*correct/graded).toFixed(1)+"%.":" Accuracy is pending."} Each response counts once, including both segments of a campaign. Multiple providers may answer the same prompt.</p>
      <h2>Most consequential error</h2>
      {worst?<><p>{worst.task} · {worst.id} · {worst.note}</p><p>{impact}</p></>:
        <p>{mistakes.length||graded<25?"Review pending.":"The reviewer marked no responses incorrect in this sample."}</p>}
      <h2 className="report-print-only">Recorded model costs</h2>
      <p className="report-print-only">Estimated total {total} in this environment, including evaluation and connection checks. Estimated operating cost per verified lead {perLead}, using application model spend divided by {leads} current campaign-eligible suppliers with strong evidence. Excludes search fees and calls without usage. {unknown} logged usage records were incomplete.</p>
      <h2>Human and code controls</h2>
      <p>The model proposes copy and rewards. The server checks the ₹1,000 per person and ₹50,000 combined limits and compares the saved audience and copy before approval. Only a reviewer can approve a campaign. Approval creates test links and sends no messages.</p>
    </article>
  </details>;
}
