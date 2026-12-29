import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {refresh} from "../modules/scout/refresh.ts";
import {parseDirectory} from "../modules/scout/tgredco.ts";
import {searchDirectory} from "../modules/ai/scout.ts";

const query={district:"Hyderabad",count:10} as const;
const pages=[{page:1,text:Array.from({length:60},(_,i)=>"TSRE"+(180000+i)+"\nFixture Solar "+i+"\nHyderabad").join("\n")}];
const current={...parseDirectory(pages),label:"local"};
test("failed PDF and website requests preserve local records and continue",async t=>{
  const folder=await mkdtemp(join(tmpdir(),"scout-"));
  t.after(()=>rm(folder,{recursive:true}));
  const result=await refresh(query,current,new Map(),{folder,pdf:async()=>{throw Error("offline")},
    site:async id=>{if(id==="TSRE180005")throw Error("timeout");return "Fixture Solar 27 solar installation"}});
  assert.equal(result.catalog,current);
  assert.equal(result.steps.length,8);
  assert.equal(result.checks.get("TSRE180027")?.summary,"Name match · installation mentioned");
  await assert.rejects(readFile(join(folder,"results.json")),{code:"ENOENT"});
});
test("incomplete refresh cannot replace saved results",async t=>{
  const folder=await mkdtemp(join(tmpdir(),"scout-"));
  t.after(()=>rm(folder,{recursive:true}));
  const result=await refresh(query,current,new Map(),{folder,pdf:async()=>[],site:async()=>"no evidence"});
  assert.match(result.steps[0].message,/Incomplete/);
  assert.equal(result.catalog.candidates.length,60);
});
test("store parsed records and exclude conflicting IDs from search",async t=>{
  const folder=await mkdtemp(join(tmpdir(),"scout-"));
  t.after(()=>rm(folder,{recursive:true}));
  const data=[...pages,{page:2,text:"TSRE180000\nDifferent Name\nHyderabad"}];
  const r=await refresh(query,current,new Map(),{folder,pdf:async()=>data,site:async()=>"no evidence"});
  const stored=JSON.parse(await readFile(join(folder,"results.json"),"utf8"));
  assert.equal(stored.candidates.length,60);
  assert.equal(searchDirectory(r.catalog.candidates,query,r.checks).matches,59);
});

test("website checks respect the count and concurrency limit, preserving order",async t=>{
  const folder=await mkdtemp(join(tmpdir(),"scout-"));
  t.after(()=>rm(folder,{recursive:true}));
  let active=0,peak=0;
  const calls:string[]=[];
  const result=await refresh({...query,count:5},current,new Map(),{folder,pdf:async()=>pages,site:async (id,index)=>{
    if(index===0)calls.push(id);
    peak=Math.max(peak,++active);
    await new Promise(resolve=>setTimeout(resolve,calls.length===1?10:1));
    active--;
    return "Fixture Solar "+Number(id.slice(-3));
  }});
  assert.equal(peak,4);
  assert.equal(calls.length,5);
  assert.equal(result.checks.size,5);
  assert.deepEqual(result.steps.slice(1).map(s=>s.source),calls.map(id=>result.checks.get(id)?.source));
});
test("prioritize shortlisted suppliers and report partial evidence without saving contact text",async t=>{
  const folder=await mkdtemp(join(tmpdir(),"scout-"));
  t.after(()=>rm(folder,{recursive:true}));
  const id="TSRE180027";
  const pdf=[...pages,{page:2,text:id+"\nFixture Solar 27\nPlot 122 Hyderabad 500032\ninfo@example.org"}];
  const result=await refresh({...query,count:1},current,new Map(),{folder,pdf:async()=>pdf,
    site:async (key,index)=>{
      assert.equal(key,id);
      if(index===0) throw Error("unavailable");
      return "Fixture Solar 27\nPlot 122 Hyderabad 500032\nservice@example.org";
    }},new Map([[id,100]]));
  assert.match(result.steps[1].message,/2\/3 pages read · some pages unavailable/);
  assert.deepEqual(result.checks.get(id)?.pages?.[1].signals,["Business domain matches","PIN matches","Plot number matches","District matches"]);
  assert.doesNotMatch(await readFile(join(folder,"checks.json"),"utf8"),/example.org|500032/);
});
