import {configured} from "../../modules/scout/recovery";
import {requireReviewer} from "../../modules/platform/access";
import Header from "../Header";
import {Badge,Icon} from "../UI";
import {review, latestChecks} from "../../modules/scout/review";
import {assessments} from "../../modules/analyst/store";
import {shortlist,selectRows} from "../../modules/scout/shortlist";
import {actions,options} from "../../modules/analyst/advisor";
import SupplierReview from "./SupplierReview";
import Advice from "./Advice";

export const dynamic="force-dynamic";

export default async function Analyst({searchParams}:{searchParams:Promise<{q?:string;run?:string}>}) {
  await requireReviewer();
  const {run}=await searchParams;
  const scope=run===undefined?undefined:await shortlist(run);
  if(run!==undefined&&!scope)return <main>Search unavailable. <a href="/">Run Scout again</a></main>;
  const suffix=scope?"?run="+scope.runId:"";
  const q=String((await searchParams).q||"").trim().toLowerCase();
  const [directory,checks]=await Promise.all([review(),latestChecks()]);
  const ratings=await assessments(directory.candidates,checks);
  const all=selectRows(directory.candidates,scope).map(c=>({c,a:ratings.get(c.registration)!}));
  const reviewed=all.filter(({a})=>a.review||a.live||a.history.length);
  const rows=(q?all.filter(({c})=>(c.name+" "+c.registration).toLowerCase().includes(q)):scope?all:reviewed)
    .sort((x,y)=>y.a.total-x.a.total);
  return <><Header active="Analyst" run={scope?.runId}/><main>
    <div className="heading"><h1>Supplier evidence</h1><a className="button" href={"/campaign"+suffix}>Review campaign <Icon name="Arrow"/></a></div>
    {scope&&<p>{scope.query.district} · {all.length} of {scope.ids.length} shortlisted suppliers still match. Fresh strong matches enter the proposed audience. Reject or flag a supplier to withhold it.</p>}

    <section>{[["Approved",reviewed.filter(x=>x.a.approved).length],["Strong evidence",reviewed.filter(x=>x.a.status==="Strong evidence").length],
      ["Needs review",reviewed.filter(x=>x.a.flags.length).length],["Not enough evidence",reviewed.filter(x=>x.a.status==="Not enough evidence").length]].map(([label,value])=>
      <div key={label}><small>{label}</small><h3>{value}</h3></div>)}</section>
    <details className="footnote"><summary>How scores work</summary><p>Scores do not verify work quality or availability. A source listing earns 20 points. A company name match earns 25 or a brand match earns 10. Matching postal codes earn 20. A reviewed installation description or a direct installation claim on a page matching the name and PIN on a corroborated website earns 35, solar EPC earns 25 and keyword matches alone earn 10. Flags cap the score at 49. Conflicting registrations score zero. Strong evidence requires 85 points, a company name match and matching postal codes or a corroborated plot, locality and district when no directory PIN is available. Shared leadership and email domains help guide review but earn no extra points.</p></details>
    <form className="lookup">{scope&&<input type="hidden" name="run" value={scope.runId}/>}<input name="q" defaultValue={q} aria-label="Search all suppliers" placeholder="Search all names or IDs"/><button>Search</button>{q&&<a href={"/analyst"+suffix}>Show all</a>}</form>
    {!rows.length && <p>No matching reviews. Search a registration or run a website check in Scout.</p>}
    {reviewed.length>0 && rows.some(x=>x.a.review||x.a.live) && (configured()?<Advice run={scope?.runId} ids={rows.filter(x=>x.a.review||x.a.live).slice(0,25).map(x=>x.c.registration)}/>:<p>AI suggestions are off. Open a supplier to review the score and sources.</p>)}
    {rows.map(({c,a})=><details className="evidence" open={rows.length===1} key={c.registration}>
      <summary className="heading"><div><small>{c.registration} · {c.serviceZone?c.serviceZone+" zone · historical":c.addressClues?.district||c.locationHint}{c.sources.length>1?` · ${c.sources.length} sources`:""}</small><h3>{c.name}</h3><small>Review · {a.decision}{a.proposed?" · Proposed":a.status==="Strong evidence"&&!a.current?" · Refresh evidence":""}</small></div>
      <div className="line"><strong>{a.total}/100</strong> <Badge label={a.status}/><Icon name="Next"/></div></summary>
      {a.flags.map(f=><p key={f} className="flag">{f}</p>)}
      {!a.review&&!a.live&&<p>Directory only · PIN {c.directoryPin||"unknown"}{c.addressClues?.plot?` · Plot ${c.addressClues.plot}`:""}{c.addressClues?.locality?` · ${c.addressClues.locality}`:""} · {checks.get(c.registration)?.kind==="Discovery attempt"?"Website unconfirmed":"Website research pending"}</p>}
      {a.review?.companySource&&a.review.urls.includes(a.review.companySource.url)&&<p>Company name on source · <a href={a.review.companySource.url} target="_blank" rel="noreferrer">{a.review.companySource.name} ↗</a></p>}
      {a.review && <p>{a.review.note}</p>}
      {a.review?.findings?.map(({source,detail})=>a.review?.urls.includes(source) &&
        <p key={source}>{detail} <a href={source} target="_blank" rel="noreferrer">{new URL(source).hostname} ↗</a></p>)}
      <p><strong>Next check</strong> · {actions[options(a)[0]]}</p>
      {a.live && <p>Automated website check · {a.live.discovery||"Curated source"} · {a.live.checked?.slice(0,10)} · {a.live.summary}{a.live.addressMatch?` · Address validation: ${a.live.addressMatch}`:""}</p>}
      {a.live?.pages?.map(page=><p key={page.source}>
        <a href={page.source} target="_blank" rel="noreferrer">{new URL(page.source).hostname+new URL(page.source).pathname} ↗</a>
        {" · "+[page.summary,...page.signals].join(" · ")}
        {page.quote&&<><br/><q>{page.quote}</q></>}
      </p>)}
      <h4>Score breakdown and sources</h4>
        <ul>{a.reasons.map(r=><li key={r.label}><strong>{r.label} · {r.points} points</strong>{r.detail?` — ${r.detail}`:""}</li>)}</ul>
        {a.review && <p>Reviewed {a.review.checked} · Directory PIN {c.directoryPin||"unknown"} · Website PIN {a.review.webPin||"unknown"}</p>}
        {[...new Set([...c.sources,...(a.review?.urls||[]),...(a.live?.source?[a.live.source]:[])])].filter(url=>!a.review?.findings?.some(f=>f.source===url) && !a.live?.pages?.some(p=>p.source===url)).map(url=>
          <div key={url}><a href={url} target="_blank" rel="noreferrer">{url.includes("#page=")
            ? `${url.includes("mahadiscom")?"MSEDCL":url.includes("nredcap")?"NREDCAP":"TGREDCO"} page ${url.split("=").pop()}`
            : new URL(url).hostname+new URL(url).pathname} ↗</a></div>)}
      {a.history.length>0&&<details className="footnote">
        <summary>Review history ({a.history.length})</summary>
        {a.history.slice().reverse().map(d=><div key={d.at}>
          <p><strong>{d.action}</strong> · {d.at.slice(0,16).replace("T"," ")} UTC · {d.actor}</p>
          <p>{d.note} <a href={d.source} target="_blank" rel="noreferrer">Evidence ↗</a></p>
        </div>)}
      </details>}
      <SupplierReview key={a.history.length} registration={c.registration} name={c.name} page={c.sources[0]}
        version={a.history.length} conflict={!!c.conflict} pdfPin={c.directoryPin} webPin={a.review?.webPin||a.live?.matchedPin}
        service={a.service==="install"||a.service==="epc"?a.service:a.live?.pages?.some(p=>/epc/i.test(p.source)||p.signals.some(s=>/epc/i.test(s)))?"epc":a.service==="mention"?"install":undefined}
        source={a.review?.urls[0]||a.live?.source}/>
      </details>)}
  </main></>;
}
