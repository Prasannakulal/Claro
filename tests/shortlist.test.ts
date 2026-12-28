import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {shortlist,selectRows} from "../modules/scout/shortlist.ts";
import {parseDirectory} from "../modules/scout/tgredco.ts";
import {commit,loadCampaign} from "../modules/campaign/store.ts";
import {starter,transition,type State} from "../modules/campaign/rules.ts";

const runId=crypto.randomUUID();
const query={district:"Hyderabad",count:2} as const;
const ids=["TSRE180027","TSRE180023"];
const event={runId,query,ids,returned:2,step:"search_directory"};
const rows=parseDirectory([{page:1,text:"TSRE180023\nExample Solar\nHyderabad\nTSRE180027\nOther Solar\nHyderabad\nTSRE180066\nThird Solar\nHyderabad"}]).candidates;

test("retain search order, exclude additions, changed districts and conflicts",async()=>{
  const scope=await shortlist(runId,async()=>event);
  assert.ok(scope);
  assert.deepEqual(selectRows(rows,scope).map(c=>c.registration),ids);
  assert.deepEqual(selectRows([{...rows[0],conflict:true},{...rows[1],locationHint:"Medchal–Malkajgiri"}],scope),[]);
  assert.deepEqual(selectRows(rows,{...scope,ids:[]}),[]);
});
test("malformed, unrelated and missing search events fail closed",async()=>{
  for(const patch of [{ids:[ids[0],ids[0]]},{step:"plan"},{query:{...query,count:1}},{runId:"different"},{returned:0},{ids:["url",ids[1]]}]){
    assert.equal(await shortlist(runId,async()=>({...event,...patch})),undefined);
  }
  assert.equal(await shortlist("invalid"),undefined);
});
const audience=[{id:ids[0],name:"Other Solar",segment:"install" as const}];
test("changing search requires saving even when the same suppliers qualify",async t=>{
  const folder=await mkdtemp(join(tmpdir(),"scope-"));
  t.after(()=>rm(folder,{recursive:true}));
  await commit(0,"save",starter,audience,undefined,folder,event);
  const other={...event,runId:crypto.randomUUID()};
  for(const scope of [undefined,other])
    await assert.rejects(commit(1,"approve",starter,audience,undefined,folder,scope),/shortlist/);
  await commit(1,"approve",starter,audience,undefined,folder,event);
  assert.equal((await loadCampaign([],folder)).runId,runId);
  const switched=await commit(2,"save",starter,audience,undefined,folder,other);
  assert.equal(switched.status,"Draft");
  assert.equal(switched.invites,undefined);
});
test("JSON object key order cannot block approval or hide edits",()=>{
  const saved:State={version:1,status:"Draft",source:"Test",updated:"",audience,draft:starter};
  const reordered=JSON.parse(JSON.stringify(saved,(_,v)=>v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).reverse()):v));
  assert.equal(transition(reordered,"approve",starter,audience).status,"Approved");
  reordered.draft.install.reward++;
  assert.throws(()=>transition(reordered,"approve",starter,audience),/Save changes/);
});
