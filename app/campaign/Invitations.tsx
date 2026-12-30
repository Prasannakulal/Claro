"use client";
import {useState} from "react";
import {titles,type State} from "../../modules/campaign/rules";

export default function Invitations({state,disabled}:{state:State;disabled:boolean}){
  const [language,setLanguage]=useState("en");
  const [follow,setFollow]=useState(false);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [manual,setManual]=useState("");
  async function copy(token:string,n:number){
    setBusy(true);setNotice("");setManual("");
    try{
      const response=await fetch("/api/campaign",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"invitation",version:state.version,runId:state.runId,token,language,follow}),
        signal:AbortSignal.timeout(15000)});
      const data=await response.json();
      if(!response.ok)return setNotice(data.error||"Reload to check the invitation.");
      const text=data.copy+"\n"+new URL(data.path,window.location.origin).href;
      try{
        await navigator.clipboard.writeText(text);
        setNotice("Copied for tester "+n+". Nothing was sent.");
      }catch{
        setManual(text);setNotice("Clipboard unavailable. Select the message below to copy it manually.");
      }
    }catch{setNotice("Unable to confirm the invitation. Retry before sharing.")}
    finally{setBusy(false)}
  }
  return <>
    <p>Use one private link per consenting tester. Local links only work on this device. Share hosted links only with yourself and up to four consenting testers.</p>
    <fieldset disabled={busy||disabled} onChange={()=>{setNotice("");setManual("")}}>
      <legend>Approved message</legend>
      <label>Language <select value={language} onChange={e=>setLanguage(e.target.value)}>
        <option value="en">English</option><option value="te">తెలుగు</option></select></label>{" "}
      <label>Message <select value={follow?"follow":"first"} onChange={e=>setFollow(e.target.value==="follow")}>
        <option value="first">Invitation</option><option value="follow">Follow-up</option></select></label>
      {state.invites?.map((i,n)=><p key={i.token}>
        <a target="_blank" rel="noreferrer" href={"/join/"+i.token}>Tester {n+1} · {titles[i.segment]} ↗</a>
        {" · "}{i.status==="Ignored"?"Opted out":i.status}{" "}
        {(i.status==="Pending"||i.status==="Opened")&&<button type="button" className="secondary"
          onClick={()=>copy(i.token,n+1)}>Copy with link</button>}
      </p>)}
    </fieldset>
    <p role="status">{notice}</p>
    {manual&&<textarea readOnly aria-label="Approved message with private link" rows={7} style={{width:"100%"}} onFocus={e=>e.target.select()} value={manual}/>}
  </>;
}
