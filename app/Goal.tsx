"use client";
import {sourceLabel} from "../modules/scout/source-label";
import {searchResponse} from "../modules/orchestrator/progress";
import {Icon} from "./UI";
import Solar from "./Solar";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Candidate } from "../modules/scout/tgredco";
import type { Plan } from "../modules/ai/planner";

type Result = {suggestions?:Record<string,string>;verified:number;shortfall:number;campaign?:string;ready?:boolean;runId:string;discoverySummary?:string;steps:{source:string;message:string}[];model?:string;notice:string;query:Plan;source:string;matches:number;rows:(Candidate & {website?:string;score:number;proposed:boolean;decision:string})[];
  metering:null|{input:number;output:number;estimatedUSD:number}};

export default function Goal({aiEnabled}:{aiEnabled:boolean}) {
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<{message:string;code:string}|null>(null);
  const [preparing,setPreparing]=useState(false);
  const [progress,setProgress]=useState<string[]>([]);
  const [result,setResult]=useState<Result|null>(null);
  return <div className="discovery"><div className="hero">
      <div><h1>Find solar installers<br/>in your district.</h1>
      <p>“Near” means the listed district or a labelled service zone. Scores reflect available evidence. Confirm service area and reliability before approval.</p></div>
      <Solar/>
    </div>
    <div className="prompt">
    <form id="scout-form" onSubmit={async event=>{
      event.preventDefault();
      if(busy)return;
      const params=new FormData(event.currentTarget);
      setProgress([]);setBusy(true);setError(null);
      try{
        const res=await fetch("/api/scout",{method:"POST",headers:{Accept:"application/x-ndjson","Content-Type":"application/json"},
          body:JSON.stringify(Object.fromEntries(params)),signal:AbortSignal.timeout(245000)});
        const data=await searchResponse(res,text=>setProgress(items=>[...items,text]));
        if(!res.ok||!data?.query||!Array.isArray(data.rows)){
          setError({message:data?.error||"The server returned an unexpected response. Please retry.",code:data?.code||"SERVER"});
        }else{
          setResult(data);
          if(params.has("campaign")&&data.verified>0){
            setPreparing(true);
            try{
              const response=await fetch("/api/campaign",{method:"POST",headers:{"Content-Type":"application/json"},
                body:JSON.stringify({action:"prepare",runId:data.runId}),signal:AbortSignal.timeout(155000)});
              const preview=await response.json();
              setResult({...data,ready:response.ok,campaign:response.ok?
                "Draft ready for "+preview.count+" eligible recipients · "+preview.model:preview.error});
            }catch{setResult({...data,campaign:"Draft unavailable. Your search is saved. Retry generation in Campaign."})}
            finally{setPreparing(false)}
          }
          if(data.steps.length)router.refresh();
        }
      }catch(e){
        setError({message:e instanceof Error&&e.name==="TimeoutError"?
          "Search timed out. Retry to continue from saved evidence.":
          "Couldn’t connect to the search server. Check your connection and retry.",code:"NETWORK"});
      }finally{setBusy(false)}
    }}>
      <div className="ask"><Icon name="Scout" size={21}/>
      <input name="goal" required maxLength={500} aria-label="Search goal" disabled={busy}
        onChange={()=>{setError(null);setResult(null)}} defaultValue="Find 10 solar installers in Hyderabad"/>
      <button aria-label={busy?"Searching":"Run Scout"} disabled={busy}>{busy?"Searching…":"Run Scout"}<Icon name="Arrow"/></button></div>
      <div className="search-options"><label className="toggle"><input type="checkbox" name="live" disabled={busy}/> Force a fresh check even when saved evidence is current</label>
      {aiEnabled&&<label className="toggle"><input type="checkbox" name="campaign" disabled={busy} defaultChecked/> Prepare an AI draft for eligible suppliers</label>}
      {!aiEnabled&&<small>Directory mode · AI planning is off</small>}</div>
    </form></div>
    <div className="results" aria-live="polite">
      {busy&&<p role="status">{preparing?"Preparing a bilingual draft for review…":progress.at(-1)??"Starting search…"}</p>}
      {progress.length>0&&<details><summary>Execution history</summary><ol>{progress.map((line,i)=><li key={i}>{line}</li>)}</ol></details>}
      {error&&<div role="alert" className="search-error">{error.message}
        {error.code==="AUTH"?<a className="button" href="/login">Sign in</a>:error.code!=="INPUT"&&<button className="secondary" form="scout-form">Retry</button>}
      </div>}
      {(error||(busy&&!preparing))&&result&&<p>Showing the last successful search.</p>}
      {result && <>
        {result.notice&&<p>{aiEnabled?result.notice+" ":""}Showing directory matches without AI planning.</p>}
        <strong>{result.query.district} · {result.rows.length} of {result.query.count} requested candidates</strong>
        {result.campaign&&<p role="status">{result.campaign}</p>}
        {result.ready&&<a className="button" href={"/campaign?run="+result.runId}>Review draft →</a>}
        {result.discoverySummary&&<p>{result.discoverySummary}</p>}
        {result.rows.length < result.query.count && <p>Only {result.rows.length} matching candidates were found. No other districts were included.</p>}
        {result.rows.some(c=>c.serviceZone)&&<p>MSEDCL lists historical service zones. Check each agency’s current location and installation services before approval.</p>}
        {!result.verified&&<p>No draft prepared. Check the sources and resolve missing evidence before including suppliers.</p>}
        {result.steps.some(step=>/unavailable|incomplete|restricted/i.test(step.message))&&<p>Some sources could not be refreshed. Check search details for saved evidence.</p>}
        <details><summary>Search details</summary><p>{result.source} · {result.matches} location matches · {result.model??"Directory search"}
          {result.metering ? " · "+result.metering.input+" input / "+result.metering.output+" output tokens · estimated $"+result.metering.estimatedUSD.toFixed(6) : result.model?" · usage unavailable":""}</p>
        {result.steps.map((step,i)=><p key={step.source+i}><a href={step.source} target="_blank" rel="noreferrer">{new URL(step.source).hostname}</a> · {step.message}</p>)}
        </details><ol>{result.rows.map(c=>{
          const inspect="/analyst?run="+result.runId+"&q="+c.registration;
          return <li key={c.registration}>
            <a href={inspect}>{c.name}</a> · {c.score}/100 · {c.status} · {c.proposed?"Proposed":c.decision}
            {c.serviceZone&&<small> · Historical {c.serviceZone} zone</small>}
            <div>{c.website?<a href={c.website} target="_blank" rel="noreferrer">Company evidence ↗</a>:<small>Company website unconfirmed</small>}
              {c.sources.map(url=><span key={url}> · <a href={url} target="_blank" rel="noreferrer">{sourceLabel(url)} ↗</a></span>)}
              {" · "}<a href={inspect}>Inspect</a></div>
            {result.suggestions?.[c.registration]&&<div><small>AI suggests · {result.suggestions[c.registration]}</small></div>}
          </li>;
        })}</ol>
        {result.rows.length>0 && <a className="button" href={"/analyst?run="+result.runId}>Review this shortlist →</a>}
      </>}
    </div>
  </div>;
}
