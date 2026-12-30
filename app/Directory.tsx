"use client";
import {sourceLabel} from "../modules/scout/source-label";
import {useState} from "react";
import {Badge,Icon} from "./UI";
type Row={registration:string;name:string;locationHint:string;status:string;sources:string[]};
export default function Directory({rows,initial}:{rows:Row[];initial:string}){
  const [q,search]=useState(initial),[district,choose]=useState(""),[page,setPage]=useState(0);
  const matches=rows.filter(r=>(!district||district===r.locationHint)&&
    [r.name,r.registration,r.locationHint].join(" ").toLowerCase().includes(q.trim().toLowerCase()));
  const size=10,index=Math.min(page,Math.max(0,Math.ceil(matches.length/size)-1)),start=index*size;
  return <article className="directory">
    <div className="toolbar">
      <h2>Supplier directory <span className="count">{matches.length}</span></h2>
      <label className="search"><Icon name="Scout"/><input type="search" aria-label="Search directory" placeholder="Name or ID" value={q} onChange={e=>{search(e.target.value);setPage(0)}}/></label>
      <label className="filter"><Icon name="Filter"/><select aria-label="Filter by district" value={district} onChange={e=>{choose(e.target.value);setPage(0)}}>
        <option value="">All districts</option>{[...new Set(rows.map(r=>r.locationHint))].sort().map(d=><option key={d}>{d}</option>)}
      </select></label>
    </div>
    <table><thead><tr><th>Supplier</th><th>District hint</th><th>Evidence</th><th>Source</th><th aria-label="View"/></tr></thead>
      <tbody>{matches.slice(start,start+size).map(c=>{
        const href="/analyst?q="+c.registration;
        return <tr key={c.registration}>
          <td><a className="supplier" href={href}><span className="initials">{c.name.split(/\s+/).slice(0,2).map(w=>w[0]).join("").toUpperCase()}</span><div>{c.name}<small>{c.registration}</small></div></a></td>
          <td><span className="line"><Icon name="Pin" size={15}/>{c.locationHint}</span></td>
          <td><Badge label={c.status}/></td>
          <td>{c.sources.map(url=><a className="line" key={url} href={url} target="_blank" rel="noreferrer"><Icon name="File" size={15}/>{sourceLabel(url)}<Icon name="External" size={13}/></a>)}</td>
          <td><a href={href} aria-label={"Inspect "+c.name}><Icon name="Next"/></a></td></tr>
      })}</tbody></table>
    {!matches.length?<p className="empty">No matching suppliers. <button className="secondary" onClick={()=>{search("");choose("");setPage(0)}}>Clear filters</button></p>:
      <div className="pager">{start+1}–{Math.min(start+size,matches.length)} of {matches.length}
        <button className="secondary" disabled={!index} onClick={()=>setPage(index-1)}>Previous</button>
        <button className="secondary" disabled={start+size>=matches.length} onClick={()=>setPage(index+1)}>Next</button></div>}
  </article>
}
