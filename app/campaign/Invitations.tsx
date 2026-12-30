"use client";
import {Icon} from "../UI";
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
    <fieldset className="invite-list" aria-label="Approved message" disabled={busy||disabled} onChange={()=>{setNotice("");setManual("")}}>
      <div className="invite-header">
        <h2>Tester invitations</h2>
        <div className="invite-options">
          <label>Language<select value={language} onChange={e=>setLanguage(e.target.value)}>
            <option value="en">English</option><option value="te">తెలుగు</option>
          </select></label>
          <label>Message<select value={follow?"follow":"first"} onChange={e=>setFollow(e.target.value==="follow")}>
            <option value="first">Invitation</option><option value="follow">Follow-up</option>
          </select></label>
        </div>
      </div>
      <p>Use one private link per person. Local links work only on this device. Share hosted links only with yourself and up to four consenting testers.</p>
      <div className="invite-row invite-labels" aria-hidden="true">
        <span>Tester</span><span>Group</span><span>Status</span><span>Approved message</span>
      </div>
      {state.invites?.map((i,n)=><div className="invite-row" key={i.token}>
        <a target="_blank" rel="noreferrer" href={"/join/"+i.token}>Tester {n+1} <Icon name="External" size={15}/></a>
        <span className="invite-group">{titles[i.segment]}</span>
        <span className={"badge"+(i.status==="Joined"?" good":"")}>{i.status==="Ignored"?"Opted out":i.status}</span>
        {(i.status==="Pending"||i.status==="Opened")&&<button type="button" className="secondary"
          aria-label={`Copy with link for tester ${n+1}`} onClick={()=>copy(i.token,n+1)}>Copy with link</button>}
      </div>)}
    </fieldset>
    <p className="invite-notice" role="status">{notice}</p>
    {manual&&<textarea readOnly aria-label="Approved message with private link" rows={7} style={{width:"100%"}} onFocus={e=>e.target.select()} value={manual}/>}
  </>;
}
