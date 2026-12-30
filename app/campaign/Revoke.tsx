"use client";
import {useState} from "react";

export default function Revoke({runId,version}:{runId?:string;version:number}){
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [done,setDone]=useState(false);
  async function reject(){
    setBusy(true);
    try{
      const response=await fetch("/api/campaign",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({runId,version,action:"reject"}),signal:AbortSignal.timeout(15000)});
      const result=await response.json();
      if(!response.ok)return setNotice(result.error||"Reload to check the current campaign.");
      setDone(true);
      setNotice("Tester links revoked. "+(result.warning||""));
    }catch{setNotice("Could not confirm revocation. Reload to check campaign status.")}
    finally{setBusy(false)}
  }
  return <article className="evidence">
    <h3>Saved campaign · version {version}</h3>
    {!done&&<><p>Rejecting this campaign disables all its tester links and removes individual responses. Aggregate counts are retained.</p>
    <button disabled={busy} onClick={reject}>Reject campaign and revoke links</button></>}
    <p role="status">{notice}</p>
  </article>;
}
