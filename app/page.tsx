import {requireReviewer} from "../modules/platform/access";
import Signout from "../app/Signout";
import Goal from "./Goal";
import { review, latestChecks } from "../modules/scout/review";
import { directory } from "../modules/scout/tgredco";

export const dynamic = "force-dynamic";
export default async function Home({searchParams}: {searchParams: Promise<{q?:string}>}) {
  await requireReviewer();
  const [result, checks] = await Promise.all([review(), latestChecks()]);
  const q = String((await searchParams).q || "").trim();
  const rows = result.candidates.filter(c =>
    [c.name,c.registration,c.locationHint].join(" ").toLowerCase().includes(q.toLowerCase()));
  return <>
    <header><strong><b>☀</b> Engineer Network</strong><a href="/evaluation">AI review &amp; cost</a><Signout/></header>
    <main>
      <small>01 &nbsp; / &nbsp; SCOUT</small>
      <h1>Supplier discovery</h1>
      <p>Review potential partners from the <a href={directory}>TGREDCO directory ↗</a>. Installation services and district still need verification.</p>
      <a className="open" href="/analyst">02 &nbsp; Review evidence and scores →</a><Goal/><section><div><small>DATA SOURCE</small><h3>{result.label}</h3></div>
        <div><small>CANDIDATES</small><h3>{result.candidates.length}</h3></div>
        <div><small>DUPLICATES MERGED</small><h3>{result.duplicates}</h3></div>
        <div><small>PARSE ISSUES</small><h3>{result.issues.length}</h3></div></section>
      {!!result.issues.length && <details><summary>Inspect parsing issues</summary>{result.issues.map((issue,i)=><p key={i}>{issue}</p>)}</details>}
      <form><input name="q" aria-label="Filter suppliers" placeholder="Name, registration or location" defaultValue={q}/>
        <button>Filter</button>{q && <a href="/">Clear</a>}</form>
      <article><table><thead><tr><th>Supplier</th><th>Location clue</th><th>Status</th><th>Evidence</th></tr></thead>
      <tbody>{rows.map(c=>{
        const check = checks.get(c.registration);
        return <tr key={c.registration}><td><strong>{c.name}</strong><code>{c.registration}</code></td>
        <td>{c.locationHint}</td><td><span>{c.conflict?"Conflicting names":c.status}</span></td><td>{c.sources.map(url=><a key={url} href={url} target="_blank" rel="noreferrer">Page {url.split("=").pop()} ↗ </a>)}{check && check.name === c.name && <div className="check">
          <a href={check.source} target="_blank" rel="noreferrer">{check.kind} ↗</a>
          <div>{check.summary}</div></div>}</td></tr>})}</tbody></table>
      {!rows.length && <p>{q ? "No matching suppliers." : "Run the Scout import to load suppliers."}</p>}</article>
    </main></>;
}
