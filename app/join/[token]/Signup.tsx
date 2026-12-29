"use client";
import {useRouter} from "next/navigation";
import {useState} from "react";
import {districts,skills} from "../../../modules/onboarding/testers";
export default function Signup({token,joined=false}:{token:string;joined?:boolean}){
  const router=useRouter();
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  return <form className="signup" onSubmit={async e=>{
    e.preventDefault();
    const form=new FormData(e.currentTarget);
    const event=((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value;
    setBusy(true);
    try{
      const res=await fetch("/api/join",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        token,event,district:form.get("district"),skill:form.get("skill"),consent:form.get("consent")==="on"})});
      if(!res.ok)return setNotice((await res.json()).error||"Reload to check this invitation.");
      router.refresh();setNotice(event==="Opened"?"Recorded as opened. You can still join.":"Response recorded.");
    }catch{setNotice("Unable to record your response. Reload and try again.")}
    finally{setBusy(false)}
  }}>
    {joined?<button disabled={busy} className="secondary" value="Withdraw">Withdraw consent and remove my signup</button>:<>
    <label>District<select name="district" required defaultValue=""><option disabled value="">Choose district</option>{districts.map(d=><option key={d}>{d}</option>)}</select></label>
    <label>Skill<select name="skill" required defaultValue=""><option disabled value="">Choose skill</option>{skills.map(d=><option key={d}>{d}</option>)}</select></label>
    <label><input type="checkbox" required name="consent" style={{width:"auto"}}/> I agree to save my district, skill and signup time for this test and show a generated alias on the district leaderboard.</label>
    <button disabled={busy} value="Joined">Join test network</button>
    <small>Optional feedback records a response and time only.</small>
    <button disabled={busy} formNoValidate className="secondary" value="Opened">Record as opened</button>
    <button disabled={busy} formNoValidate className="secondary" value="Ignored">Skip and opt out · వైదొలగండి</button></>}
    <div aria-live="polite">{notice}</div>
  </form>
}
