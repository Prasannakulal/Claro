"use client";
import {Icon} from "./UI";
import Solar from "./Solar";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Candidate } from "../modules/scout/tgredco";
import type { Plan } from "../modules/ai/planner";

type Result = {runId:string;discoverySummary?:string;steps:{source:string;message:string}[];model?:string;notice:string;query:Plan;source:string;matches:number;rows:(Candidate & {score:number})[];
  metering:null|{input:number;output:number;estimatedUSD:number}};

export default function Goal({aiEnabled}:{aiEnabled:boolean}) {
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<{message:string;code:string}|null>(null);
  const [refreshing,setRefreshing]=useState(false);
  const [result,setResult]=useState<Result|null>(null);
  return <div className="discovery"><div className="hero">
      <div><h1>Find solar installers<br/>in your district.</h1>
      <p>Search Hyderabad, Medchal–Malkajgiri, Warangal, or other supported districts, then review the evidence for each supplier.</p></div>
      <Solar/>
    </div>
    <div className="prompt">
    <form id="scout-form" onSubmit={async event=>{
      event.preventDefault();
      if(busy)return;
      const params=new FormData(event.currentTarget);
      const refresh=params.has("live");
      setRefreshing(refresh);setBusy(true);setError(null);
      try{
        const res=await fetch("/api/scout",{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify(Object.fromEntries(params)),signal:AbortSignal.timeout(refresh?245000:110000)});
        const data=await res.json().catch(()=>null);
        if(!res.ok||!data?.query||!Array.isArray(data.rows)){
          setError({message:data?.error||"The server returned an unexpected response. Please retry.",code:data?.code||"SERVER"});
        }else{
          setResult(data);
          if(data.steps.length)router.refresh();
        }
      }catch(e){
        setError({message:e instanceof Error&&e.name==="TimeoutError"?
          "Search timed out. Retry with public source refresh switched off.":
          "Couldn’t connect to the search server. Check your connection and retry.",code:"NETWORK"});
      }finally{setBusy(false)}
    }}>
      <div className="ask"><Icon name="Scout" size={21}/>
      <input name="goal" required maxLength={500} aria-label="Search goal" disabled={busy}
        onChange={()=>{setError(null);setResult(null)}} defaultValue="Find 10 solar installers in Hyderabad"/>
      <button aria-label={busy?"Searching":"Run Scout"} disabled={busy}>{busy?"Searching…":"Run Scout"}<Icon name="Arrow"/></button></div>
      <div className="search-options"><label className="toggle"><input type="checkbox" name="live" disabled={busy}/> Recheck saved websites and refresh the directory</label>
      {!aiEnabled&&<small>Directory mode · AI planning is off</small>}</div>
    </form></div>
    <div className="results" aria-live="polite">
      {busy&&<p role="status">{refreshing?"Checking public sources. This may take a few minutes…":"Searching for suppliers and checking websites…"}</p>}
      {error&&<div role="alert" className="search-error">{error.message}
        {error.code==="AUTH"?<a className="button" href="/login">Sign in</a>:error.code!=="INPUT"&&<button className="secondary" form="scout-form">Retry</button>}
      </div>}
      {(error||busy)&&result&&<p>Showing the last successful search.</p>}
      {result && <>
        {result.notice&&<p>{aiEnabled?result.notice+" ":""}Showing directory matches without AI planning.</p>}
        <strong>{result.query.district} · {result.rows.length} of {result.query.count} requested candidates</strong>
        {result.discoverySummary&&<p>{result.discoverySummary}</p>}
        {result.rows.length < result.query.count && <p>Too few matching records. No other districts were included.</p>}
        {result.steps.some(step=>/unavailable|incomplete|restricted/i.test(step.message))&&<p>Some sources could not be refreshed. Check search details for saved evidence.</p>}
        <details><summary>Search details</summary><p>{result.source} · {result.matches} location matches · {result.model??"Directory search"}
          {result.metering ? " · "+result.metering.input+" input / "+result.metering.output+" output tokens · estimated $"+result.metering.estimatedUSD.toFixed(6) : result.model?" · usage unavailable":""}</p>
        {result.steps.map((step,i)=><p key={step.source+i}><a href={step.source} target="_blank" rel="noreferrer">{new URL(step.source).hostname}</a> · {step.message}</p>)}
        </details><ol>{result.rows.map(c=><li key={c.registration}><a href={c.sources[0]} target="_blank" rel="noreferrer">{c.name} ↗</a> · {c.score}/100 · {c.status}{c.sources.length>1?` · ${c.sources.length} sources`:""}{c.addressClues?.plot?` · Plot ${c.addressClues.plot}`:""} · <a href={"/analyst?run="+result.runId+"&q="+c.registration}>Inspect</a></li>)}</ol>
        {result.rows.length>0 && <a className="button" href={"/analyst?run="+result.runId}>Review this shortlist →</a>}
      </>}
    </div>
  </div>;
}
