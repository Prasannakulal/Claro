"use client";
import {useState} from "react";
export default function Advice({ids}:{ids:string[]}){
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [tips,setTips]=useState<Record<string,string>>({});
  if(!ids.length)return null;
  return <div className="planner">
    <strong>Choose the next verification step for {ids.length} suppliers</strong>
    <form onSubmit={async e=>{
      e.preventDefault();
      setBusy(true);setMessage("");setTips({});
      try{
        const res=await fetch("/api/analyst",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({ids})});
        const data=await res.json();
        if(!res.ok)setMessage(data.error);
        else{
          setTips(data.suggestions);
          setMessage(data.model+" · "+(data.metering?"Estimated cost $"+data.metering.estimatedUSD.toFixed(6):"Usage unavailable"));
        }
      }catch{setMessage("Could not reach the analyst.")}
      finally{setBusy(false)}
    }}>
      <button disabled={busy}>{busy?"Checking…":"Suggest next checks"}</button>
    </form><div aria-live="polite">{message}</div>
    {Object.entries(tips).map(([id,tip])=><div key={id}><a href={"/analyst?q="+id}>{id}</a> · {tip}</div>)}
  </div>
}
