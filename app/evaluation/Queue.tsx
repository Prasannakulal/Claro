"use client";
import {useState} from "react";
import type {Output,Grade} from "../../modules/evaluation/report";
import {Icon,Badge} from "../UI";
import Mark from "./Mark";

function Answer({answer}:{answer:string}){
  try{
    const data=JSON.parse(answer);
    if(typeof data?.district==="string"&&Number.isInteger(data.count))
      return <div className="answer"><div><small>District</small><strong>{data.district}</strong></div><div><small>Installers requested</small><strong>{data.count}</strong></div></div>
    if(data?.install&&data?.epc)return <div className="copy">{["install","epc"].map(key=>{
      const offer=data[key];
      return <div key={key}><h3>{key==="install"?"Installation teams":"Solar EPC firms"} · ₹{offer.reward}</h3>
        <p>{offer.angle}</p><p>{offer.reason}</p>
        <h4>Invitation</h4><p>{offer.english}</p><p lang="te">{offer.telugu}</p>
        <h4>Follow-up</h4><p>{offer.followUp}</p><p lang="te">{offer.followUpTe}</p></div>
    })}</div>
  }catch{}
  return <div className="answer">{answer}</div>
}
export default function Queue({items}:{items:(Output&{grade?:Grade})[]}){
  const [reviewed,show]=useState(false),[task,filter]=useState(""),[id,select]=useState("");
  const filtered=items.filter(o=>!task||o.task===task);
  const list=filtered.filter(o=>!!o.grade===reviewed);
  const current=list.find(o=>o.id===id)??list[0];
  const [pending,done]=[false,true].map(flag=>filtered.filter(o=>!!o.grade===flag).length);
  return <article className="queue">
    <div className="toolbar"><h2>Review queue</h2>
      <div className="tabs">{["Pending","Reviewed"].map((label,i)=><button key={label} aria-pressed={reviewed===!!i} onClick={()=>{show(!!i);select("")}}>{label} {i?done:pending}</button>)}</div>
      <select aria-label="Filter by module" value={task} onChange={e=>{filter(e.target.value);select("")}}><option value="">All modules</option>{["Scout","Analyst","Campaign"].map(t=><option key={t}>{t}</option>)}</select>
    </div>
    {!current?<p className="empty">{reviewed?"No reviews saved for this selection.":"No pending reviews for this selection."}</p>:
    <div className="workspace">
      <div className="rail">{list.map(o=><button key={o.id} aria-pressed={o===current} onClick={()=>select(o.id)}>
        <span><small>{o.task} · {o.id.includes("groq")?"Groq":"Gemini"}</small>{o.prompt}</span><Icon name="Next" size={15}/>
      </button>)}</div>
      <div className="review" key={current.id+(current.grade?.at??"")}>
        <div className="heading"><div className="line"><Icon name={current.task==="Campaign"?"Campaign":current.task==="Analyst"?"Analyst":"Scout"}/>{current.task} · {current.id.includes("groq")?"Groq":"Gemini"}</div>
          <Badge label={current.grade?(current.grade.correct?"Correct":"Incorrect"):"Pending"}/></div>
        <h2>{current.prompt}</h2>
        {current.task==="Analyst"&&<a target="_blank" rel="noreferrer" href={"/analyst?q="+encodeURIComponent(current.prompt.split(" ")[0])}>Inspect evidence ↗</a>}
        <h4>Model response</h4><Answer answer={current.answer}/>
        <p><strong>Check against</strong> &nbsp;{current.rubric}</p>
        <Mark id={current.id} grade={current.grade}/>
        <details className="footnote"><summary>Run details</summary>{current.id} · {current.model} · {current.elapsedMs} ms · {new Date(current.at).toISOString()}</details>
      </div>
    </div>}
  </article>
}
