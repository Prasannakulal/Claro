"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import type {Grade} from "../../modules/evaluation/report";

export default function Mark({id,grade}:{id:string;grade?:Grade}){
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  return <form className="mark" onSubmit={async event=>{
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    setError("");setBusy(true);
    try{
      const res=await fetch("/api/evaluation",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id,correct:data.get("verdict")==="correct",note:data.get("note")})});
      if(!res.ok){setError((await res.json()).error);return}
      router.refresh();
    }catch{setError("Could not confirm the save. Refresh before trying again.")}
    finally{setBusy(false)}
  }}>
    <label><input type="radio" required name="verdict" value="correct" defaultChecked={grade?.correct===true}/> Correct</label>
    <label><input type="radio" required name="verdict" value="incorrect" defaultChecked={grade?.correct===false}/> Incorrect</label>
    <input name="note" aria-label="Review reason" placeholder="Why? Leave out personal details." defaultValue={grade?.note} minLength={3} maxLength={500} required/>
    <button disabled={busy}>{busy?"Saving…":grade?"Update decision":"Save decision"}</button>
    {error&&<div role="alert">{error}</div>}
  </form>;
}
