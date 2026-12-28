"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Candidate } from "../modules/scout/tgredco";
import type { Plan } from "../modules/ai/planner";

type Result = {runId:string;steps:{source:string;message:string}[];model:string;query:Plan;source:string;matches:number;rows:(Candidate & {score:number})[];
  metering:null|{input:number;output:number;estimatedUSD:number}};

export default function Goal() {
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [result,setResult]=useState<Result|null>(null);
  return <div className="planner">
    <strong>Find solar installation candidates</strong>
    <form onSubmit={async event=>{
      event.preventDefault();
      if (busy) return;
      const body=JSON.stringify(Object.fromEntries(new FormData(event.currentTarget)));
      setBusy(true); setError(""); setResult(null);
      try {
        const res=await fetch("/api/scout",{method:"POST",headers:{"Content-Type":"application/json"},body});
        const data=await res.json();
        if (!res.ok) setError(data.error || "Unable to search");
        else {setResult(data); if(data.steps.length) router.refresh();}
      } catch {setError("Could not reach the Scout server.");}
      finally {setBusy(false);}
    }}>
      <select name="provider" aria-label="AI provider" disabled={busy}>
        <option value="groq">Groq</option><option value="gemini">Gemini</option>
      </select>
      <input name="goal" required maxLength={500} aria-label="Search goal" disabled={busy}
        defaultValue="Find 10 solar installers in Hyderabad"/>
      <button disabled={busy}>{busy?"Planning…":"Run Scout"}</button>
      <label style={{width:"100%"}}><input type="checkbox" name="live" disabled={busy} style={{width:"auto"}}/> Refresh TGREDCO and matching company websites before searching</label>
    </form>
    <div aria-live="polite">
      {error && <p role="alert">{error}</p>}
      {result && <>
        <strong>{result.query.district} · {result.rows.length} of {result.query.count} requested candidates</strong>
        <p>{result.source} · {result.matches} location matches · {result.model}
          {result.metering ? " · "+result.metering.input+" input / "+result.metering.output+" output tokens · estimated $"+result.metering.estimatedUSD.toFixed(6) : " · usage unavailable"}</p>
        {result.rows.length < result.query.count && <p>Too few matching records. No other districts were included.</p>}
        {result.steps.map(step=><p key={step.source}><a href={step.source} target="_blank" rel="noreferrer">{new URL(step.source).hostname}</a> · {step.message}</p>)}
        <ol>{result.rows.map(c=><li key={c.registration}><a href={c.sources[0]} target="_blank" rel="noreferrer">{c.name} ↗</a> · {c.score}/100 · {c.status} · <a href={"/analyst?run="+result.runId+"&q="+c.registration}>Inspect</a></li>)}</ol>
        {result.rows.length>0 && <a className="open" href={"/analyst?run="+result.runId}>Review this shortlist →</a>}
      </>}
    </div>
    <small>Only your goal is sent to the selected provider. Results are unverified location matches.</small>
  </div>;
}
