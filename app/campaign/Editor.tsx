"use client";
import {outcomes} from "../../modules/onboarding/testers";
import {useState} from "react";
import {sameDraft,sameAudience,segments,titles,fields,message,budget,type Member,type State,type Segment,type Offer} from "../../modules/campaign/rules";

const labels={angle:"Campaign angle",reason:"Why this offer fits",english:"Invitation",followUp:"Follow-up",telugu:"Invitation · Telugu",followUpTe:"Follow-up · Telugu"};
export default function Editor({initial,eligible,switching}:{initial:State;eligible:Member[];switching:boolean}){
  const [state,setState]=useState(initial);
  const [draft,setDraft]=useState(initial.draft);
  const [provider,setProvider]=useState("gemini");
  const [advice,setAdvice]=useState("");
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [preview,setPreview]=useState(false);
  const unsaved=switching&&state.version===initial.version;
  const dirty=!sameDraft(state.draft,draft)||!sameAudience(state.audience,eligible);
  let total=0,warning="";
  try{total=budget(draft,eligible)}catch(e){warning=(e as Error).message}
  function edit(s:Segment,patch:Partial<Offer>){
    setNotice("");setDraft({...draft,[s]:{...draft[s],...patch}});
  }
  async function run(action:string){
    setBusy(true);setNotice("");
    try{
      const res=await fetch("/api/campaign",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action,runId:state.runId,version:state.version,draft,provider})});
      const data=await res.json();
      if(!res.ok)return setNotice(data.error);
      if(action==="learn"){
        setAdvice(data.advice);setNotice(data.usage?"Estimated cost $"+data.usage.estimatedUSD.toFixed(6):"Suggestion ready");
        return;
      }
      setAdvice("");
      setState(data.state);setDraft(data.state.draft);setPreview(action==="generate"||action==="approve");
      setNotice(data.state.status+" recorded."+ (data.usage?" Estimated cost $"+data.usage.estimatedUSD.toFixed(6):""));
    }catch{setNotice("Unable to reach the server. Reload to check the saved version.")}
    finally{setBusy(false)}
  }
  return <>
      {unsaved&&state.version>0&&<p>Saving or generating replaces the active campaign and clears its tester links and responses. <a href="/campaign">Return to active campaign</a></p>}
    <section>
      <div><small>STATUS</small><h3>{dirty||unsaved?"Unsaved changes":state.status}</h3></div>
      <div><small>PROPOSED RECIPIENTS</small><h3>{eligible.length}</h3></div>
      <div><small>COMBINED COST</small><h3>{warning?"Check amounts":"₹"+total.toLocaleString("en-IN")+" / ₹50,000"}</h3></div>
      <div><small>DRAFT SOURCE</small><h3>{state.source}</h3></div>
    </section>
    <div className="planner"><form onSubmit={e=>e.preventDefault()}>
      <select aria-label="Model provider" value={provider} onChange={e=>setProvider(e.target.value)} disabled={busy}><option value="gemini">Gemini</option><option value="groq">Groq</option></select>
      <button disabled={busy||dirty} onClick={()=>run("generate")}>Generate new draft</button>
      <button className="secondary" onClick={()=>setPreview(!preview)}>{preview?"Edit copy":"Preview messages"}</button>
    </form>
    <small>One active campaign. A new draft replaces the current version and requires fresh approval. Only aggregate counts go to the provider.</small></div>
    <div className="campaigns">{segments.map(s=>{
      const offer=draft[s],people=eligible.filter(m=>m.segment===s);
      return <article className="evidence" key={s}><small>{people.length} PROPOSED · {s==="install"?"TRAINING":"HANDOVER KIT"}</small>
        <h3>{titles[s]}</h3>
        <ul>{people.map(m=><li key={m.id}><a href={"/analyst?q="+m.id}>{m.name}</a></li>)}</ul>
        {!people.length&&<p>No eligible matches in this group.</p>}
        {preview?<><strong>{offer.angle}</strong><p>{offer.reason}</p>
          {([false,true]).map(te=><div key={String(te)} lang={te?"te":"en"}>
            {([false,true]).map(follow=><div key={String(follow)}><small>{follow?"FOLLOW-UP":"INVITATION"} · {te?"తెలుగు":"ENGLISH"}</small>
            <p style={{whiteSpace:"pre-line"}}>{message(s,offer,te,follow)}</p></div>)}</div>)}</>:
          <fieldset disabled={busy}><label>Benefit value per engineer (₹)<input type="number" min={1} max={1000} value={offer.reward||""} onChange={e=>edit(s,{reward:Number(e.target.value)})}/></label>
          {fields.map(f=><label key={f}>{labels[f]}<textarea maxLength={500} rows={f==="angle"?2:4} value={offer[f]} onChange={e=>edit(s,{[f]:e.target.value})}/></label>)}</fieldset>}
      </article>
    })}</div>
    {state.status==="Approved"&&!dirty&&<article className="evidence">
      <h3>Tester invitations</h3>
      <p>Use one link per consenting tester. Localhost links work only on this device. Reload to see recorded responses. A new draft or rejection deactivates these links and clears the current responses.</p>
      {state.invites?.map((i,n)=><div key={i.token}><a target="_blank" rel="noreferrer" href={"/join/"+i.token}>Tester {n+1} · {titles[i.segment]} ↗</a> · {i.status}</div>)}
      <h3>Feedback for the next draft</h3>
      {outcomes(state).map(c=><p key={c.segment}>{titles[c.segment]} · {c.joined} joined · {c.openedOnly} opened only · {c.optedOut} opted out · {c.pending} pending</p>)}
      <button disabled={busy||!state.invites?.some(i=>i.status!=="Pending")} onClick={()=>run("learn")}>Suggest an experiment with {provider}</button>
      {advice&&<p aria-live="polite">{advice}</p>}
    </article>}
    <div className="decision"><div aria-live="polite">{warning||notice||(dirty?"Save edits before approval.":!eligible.length?"Add eligible suppliers to approve.":unsaved||!state.version?"Generate or save the starter draft before approval.":"Preview both languages before approving.")}</div>
      <button className="secondary" disabled={busy||!!warning} onClick={()=>run("save")}>Save as draft</button>
      <button className="secondary" disabled={busy||unsaved||dirty||state.status==="Rejected"} onClick={()=>run("reject")}>Reject</button>
      <button disabled={busy||unsaved||!state.version||!preview||dirty||!!warning||!eligible.length||state.status!=="Draft"} onClick={()=>run("approve")}>{busy?"Working…":"Approve campaign"}</button>
    </div></>;
}
