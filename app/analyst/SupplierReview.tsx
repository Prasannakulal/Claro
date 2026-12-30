"use client";
import {useRouter} from "next/navigation";
import {useState,type FormEvent} from "react";

type Props={registration:string;name:string;page:string;version:number;conflict:boolean;
  pdfPin?:string;webPin?:string;service?:string;source?:string};

export default function SupplierReview(props:Props){
  const router=useRouter();
  const [open,setOpen]=useState(false);
  const [action,setAction]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy)return;
    const fields=new FormData(event.currentTarget);
    const {registration,name,page,version}=props;
    setBusy(true);setMessage("");
    try{
      const res=await fetch("/api/supplier-review",{method:"POST",headers:{"Content-Type":"application/json"},
        signal:AbortSignal.timeout(30000),body:JSON.stringify({...Object.fromEntries(fields),registration,name,page,
          version,action,confirmed:fields.has("confirmed")})});
      const data=await res.json();
      if(!res.ok){setMessage(data.error||"Could not save review.");setBusy(false);return}
      setMessage("Review saved. Updating supplier…");
      router.refresh();
    }catch{setMessage("Could not confirm the save. Reload to check the review history.");setBusy(false)}
  }
  return <div className="supplier-review">
    <button className="secondary" type="button" aria-expanded={open} disabled={busy}
      onClick={()=>{setOpen(!open);setAction("");setMessage("")}}>{open?"Cancel review":"Review evidence"}</button>
    {open&&<form onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend>Supplier decision</legend>
        <label>Decision<select required value={action} onChange={e=>{setAction(e.target.value);setMessage("")}}>
          <option value="">Choose a decision</option>
          <option value="Approved" disabled={props.conflict||!props.pdfPin}>Approve</option>
          <option value="Rejected">Reject</option>
          <option>Needs more research</option>
        </select></label>
        {!props.pdfPin&&<small>No directory PIN. Verify the original record before approval.</small>}
        <label>Evidence URL<input required type="url" name="source" maxLength={2048} placeholder="https://…" defaultValue={props.source}/></label>
        {action==="Approved"&&<>
          <div className="pin-pair">
            <label>Directory PIN<input name="pdfPin" required inputMode="numeric" pattern="[1-9][0-9]{5}" readOnly={!!props.pdfPin} defaultValue={props.pdfPin}/></label>
            <label>Website PIN<input name="webPin" required inputMode="numeric" pattern="[1-9][0-9]{5}" defaultValue={props.webPin}/></label>
          </div>
          <label>Verified service<select name="service" required defaultValue={props.service==="install"||props.service==="epc"?props.service:""}>
            <option value="">Select a service</option><option value="install">Solar installation</option><option value="epc">Solar EPC</option>
          </select></label>
        </>}
        <label>Review notes<textarea required name="note" minLength={5} maxLength={1000} rows={3} placeholder="What did you verify? Explain any discrepancies."/></label>
        {action==="Approved"&&<label><input type="checkbox" required name="confirmed"/> I verified the registered company, location and service against the sources above.</label>}
        <button disabled={!action||busy}>{busy?"Saving…":action==="Approved"?"Approve supplier":action==="Rejected"?"Reject supplier":"Save decision"}</button>
      </fieldset>
    </form>}
    {message&&<p role="status">{message}</p>}
  </div>
}
