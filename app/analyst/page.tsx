import {configured} from "../../modules/scout/recovery";
import {requireReviewer} from "../../modules/platform/access";
import Header from "../Header";
import {Badge,Icon} from "../UI";
import {review, latestChecks} from "../../modules/scout/review";
import {assessments} from "../../modules/analyst/store";
import {shortlist,selectRows} from "../../modules/scout/shortlist";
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
  const reviewed=all.filter(({a})=>a.review||a.live);
  const rows=(q?all.filter(({c})=>(c.name+" "+c.registration).toLowerCase().includes(q)):scope?all:reviewed)
    .sort((x,y)=>y.a.total-x.a.total);
  return <><Header active="Analyst" run={scope?.runId}/><main>
    <div className="heading"><h1>Supplier evidence</h1><a className="button" href={"/campaign"+suffix}>Review campaign <Icon name="Arrow"/></a></div>
    {scope&&<p>{scope.query.district} · {all.length} of {scope.ids.length} shortlisted suppliers still match. Only strong matches from this search can enter the campaign.</p>}

    <section>{[["Cross-checked",reviewed.length],["Strong evidence",reviewed.filter(x=>x.a.status==="Strong evidence").length],
      ["Needs review",reviewed.filter(x=>x.a.flags.length).length],["Not enough evidence",reviewed.filter(x=>x.a.status==="Not enough evidence").length]].map(([label,value])=>
      <div key={label}><small>{label}</small><h3>{value}</h3></div>)}</section>
    <details className="footnote"><summary>How scores work</summary><p>Scores do not verify work quality or availability. Registration earns 20 points. A company name match earns 25 or a brand match earns 10. Matching postal codes earn 20. Installation descriptions earn 35, solar EPC earns 25 and keyword matches alone earn 10. Flags cap the score at 49. Conflicting registrations score zero. Strong evidence requires 85 points and matching postal codes.</p></details>
    <form className="lookup">{scope&&<input type="hidden" name="run" value={scope.runId}/>}<input name="q" defaultValue={q} aria-label="Search all suppliers" placeholder="Search all names or IDs"/><button>Search</button>{q&&<a href={"/analyst"+suffix}>Show all</a>}</form>
    {!rows.length && <p>No matching reviews. Search a registration or run a website check in Scout.</p>}
    {reviewed.length>0 && rows.some(x=>x.a.review||x.a.live) && (configured()?<Advice run={scope?.runId} ids={rows.filter(x=>x.a.review||x.a.live).slice(0,25).map(x=>x.c.registration)}/>:<p>AI suggestions are off. Open a supplier to review the score and sources.</p>)}
    {rows.map(({c,a})=><details className="evidence" open={rows.length===1} key={c.registration}>
      <summary className="heading"><div><small>{c.registration} · {c.locationHint}</small><h3>{c.name}</h3></div>
      <div className="line"><strong>{a.total}/100</strong> <Badge label={a.status}/><Icon name="Next"/></div></summary>
      {a.flags.map(f=><p key={f} className="flag">{f}</p>)}
      {a.review && <p>{a.review.note}</p>}
      {a.live && <p>Automated website check · {a.live.checked?.slice(0,10)} · {a.live.summary}</p>}
      <h4>Score breakdown and sources</h4>
        <ul>{a.reasons.map(r=><li key={r.label}>{r.label} · {r.points} points</li>)}</ul>
        {a.review && <p>Reviewed {a.review.checked} · Directory PIN {a.review.pdfPin||"unknown"} · Website PIN {a.review.webPin||"unknown"}</p>}
        {[...new Set([...c.sources,...(a.review?.urls||[]),...(a.live?.source?[a.live.source]:[])])].map(url=>
          <div key={url}><a href={url} target="_blank" rel="noreferrer">{url.includes("#page=")?"TGREDCO page "+url.split("=").pop():new URL(url).hostname+new URL(url).pathname} ↗</a></div>)}
      </details>)}
  </main></>;
}
