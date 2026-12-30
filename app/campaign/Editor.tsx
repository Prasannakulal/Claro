"use client";
import Invitations from "./Invitations";
import {outcomes} from "../../modules/onboarding/testers";
import {useState} from "react";
import {sameDraft,sameAudience,segments,titles,fields,message,budget,type Member,type State,type Segment,type Offer} from "../../modules/campaign/rules";

const labels={angle:"Campaign angle",reason:"Why this offer fits",english:"Invitation",followUp:"Follow-up",telugu:"Invitation · Telugu",followUpTe:"Follow-up · Telugu"};
export default function Editor({initial,eligible,switching,aiEnabled}:{aiEnabled:boolean;initial:State;eligible:Member[];switching:boolean}){
  const [state,setState]=useState(initial);
  const [draft,setDraft]=useState(initial.draft);
  const [selected,setSelected]=useState(()=>initial.audience.map(m=>m.id));
  const audience=eligible.filter(m=>selected.includes(m.id));
  const [advice,setAdvice]=useState("");
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [preview,setPreview]=useState(switching&&initial.source!=="Starter template");
  const unsaved=switching&&state.version===initial.version;
  const dirty=!sameDraft(state.draft,draft)||!sameAudience(state.audience,audience);
  let total=0,warning="";
  try{total=budget(draft,audience)}catch(e){warning=(e as Error).message}
  function edit(s:Segment,patch:Partial<Offer>){
    setNotice("");setDraft({...draft,[s]:{...draft[s],...patch}});
  }
  async function run(action:string){
    setBusy(true);setNotice("");
    try{
      const res=await fetch("/api/campaign",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action,runId:state.runId,version:state.version,draft,selected:audience.map(m=>m.id)})});
      const data=await res.json();
      if(!res.ok)return setNotice(data.error||"Unable to save this change. Reload to check the current campaign.");
      if(action==="feedback"){
        setState({...state,invites:data.invites});setAdvice("");setNotice("Responses refreshed.");return;
      }
      if(action==="learn"){
        setAdvice(data.advice);setNotice("Suggestion ready.");
        return;
      }
      setAdvice("");
      setSelected(data.state.audience.map((m:Member)=>m.id));setState(data.state);setDraft(data.state.draft);setPreview(action==="generate"||action==="approve");
      setNotice(data.warning||data.state.status+" recorded.");
    }catch{setNotice("Unable to reach the server. Reload to check the saved version.")}
    finally{setBusy(false)}
  }
  return <>
      {unsaved&&state.version>0&&<p>Saving or generating replaces the active campaign and clears its tester links and responses. <a href="/campaign">Return to active campaign</a></p>}
    {state.status==="Approved"&&<p>Saving or generating a replacement clears existing tester links and responses. Only aggregate tester counts are retained.</p>}
    <section>
      <div><small>Status</small><h3>{dirty||unsaved?"Unsaved changes":state.status}</h3></div>
      <div><small>Recipients</small><h3>{audience.length} of {eligible.length}</h3></div>
      <div><small>Total budget</small><h3>{warning?"Check amounts":"₹"+total.toLocaleString("en-IN")+" / ₹50,000"}</h3></div>
      <div><small>Draft source</small><h3>{state.source}</h3></div>
    </section>
    <div className="planner"><form onSubmit={e=>e.preventDefault()}>
      {aiEnabled?<button disabled={busy||!audience.length||!sameDraft(state.draft,draft)} onClick={()=>run("generate")}>Generate draft</button>:<small>AI generation is off. You can edit and save the template.</small>}
      <button className="secondary" onClick={()=>setPreview(!preview)}>{preview?"Edit copy":"Preview messages"}</button>
    </form>
    <small>Saving a new draft replaces the current campaign and requires approval.</small></div>
    <details className="footnote"><summary>Choose recipients ({audience.length} of {eligible.length})</summary>
      <p>Excluding a supplier here only changes this campaign. Save and preview before approval.</p>
      {eligible.map(m=><label key={m.id} style={{display:"block"}}><input type="checkbox" disabled={busy}
        checked={selected.includes(m.id)} onChange={e=>{
          setSelected(e.target.checked?[...selected,m.id]:selected.filter(id=>id!==m.id));
          setPreview(false);setNotice("");
        }}/> {m.name} · {titles[m.segment]}</label>)}
    </details>
    <div className="campaigns">{segments.map(s=>{
      const offer=draft[s],people=audience.filter(m=>m.segment===s);
      return <article className="evidence" key={s}><small>{people.length} PROPOSED · {s==="install"?"TRAINING":"HANDOVER KIT"}</small>
        <h3>{titles[s]}</h3>
        <ul>{people.map(m=><li key={m.id}><a href={"/analyst?q="+m.id+(state.runId?"&run="+state.runId:"")}>{m.name}</a></li>)}</ul>
        {!people.length&&<p>No eligible matches in this group.</p>}
        {preview?<><strong>{offer.angle}</strong><p>{offer.reason}</p>
          {([false,true]).map(te=><div key={String(te)} lang={te?"te":"en"}>
            {([false,true]).map(follow=><div key={String(follow)}><small>{follow?"FOLLOW-UP":"INVITATION"} · {te?"తెలుగు":"ENGLISH"}</small>
            <p style={{whiteSpace:"pre-line"}}>{message(s,offer,te,follow)}</p></div>)}</div>)}</>:
          <fieldset disabled={busy}><label>Benefit value per engineer (₹)<input type="number" min={1} max={1000} value={offer.reward||""} onChange={e=>edit(s,{reward:Number(e.target.value)})}/></label>
          {fields.map(f=><label key={f}>{labels[f]}<textarea maxLength={500} rows={f==="angle"?2:4} value={offer[f]} onChange={e=>edit(s,{[f]:e.target.value})}/></label>)}</fieldset>}
      </article>
    })}</div>
    {state.status==="Approved"&&<>
      <article className="evidence tester-panel">
        <Invitations key={state.invites?.map(i=>i.status).join()} state={state} disabled={busy}/>
        <small>Replacing or rejecting this campaign disables the links and clears individual responses.</small>
      </article>
      <article className="evidence tester-panel">
        <div className="invite-header">
          <h2>Tester feedback</h2>
          <button className="secondary" disabled={busy} onClick={()=>run("feedback")}>Refresh responses</button>
        </div>
        <p>New AI drafts use combined results from up to three campaigns.</p>
        <div className="response-groups">
          {outcomes(state).map(c=><div key={c.segment}>
            <h3>{titles[c.segment]}</h3>
            <dl>
              <div><dt>Joined</dt><dd>{c.joined}</dd></div>
              <div><dt>Opened only</dt><dd>{c.openedOnly}</dd></div>
              <div><dt>Opted out</dt><dd>{c.optedOut}</dd></div>
              <div><dt>Pending</dt><dd>{c.pending}</dd></div>
            </dl>
          </div>)}
        </div>
        {aiEnabled&&<button disabled={busy||!state.invites?.some(i=>i.status!=="Pending")} onClick={()=>run("learn")}>Suggest an experiment</button>}
        {advice&&<p aria-live="polite">{advice}</p>}
      </article>
    </>}
    {!!state.history?.length&&<details className="footnote"><summary>Previous tester results</summary>
      {state.history.map(h=><div key={h.version}><strong>Version {h.version} · {h.updated.slice(0,10)}</strong>
        {h.counts.map(c=><p key={c.segment}>{titles[c.segment]} · ₹{h[c.segment]} · {c.joined} joined · {c.openedOnly} opened only · {c.optedOut} opted out · {c.pending} pending</p>)}</div>)}
    </details>}
    <div className={state.status==="Approved"?"decision approved-decision":"decision"}><div aria-live="polite">{warning||notice||(dirty?"Save edits before approval.":!audience.length?"Add eligible suppliers to approve.":unsaved||!state.version?"Save a draft before approval.":state.status==="Approved"?"Campaign approved.":"Preview both languages before approving.")}</div>
      <button className="secondary" disabled={busy||!!warning||!audience.length} onClick={()=>run("save")}>Save as draft</button>
      <button className="secondary" disabled={busy||!state.version||unsaved||state.status==="Rejected"} onClick={()=>run("reject")}>Reject</button>
      <button disabled={busy||unsaved||!state.version||!preview||dirty||!!warning||!audience.length||state.status!=="Draft"} onClick={()=>run("approve")}>{busy?"Working…":"Approve campaign"}</button>
    </div></>;
}
