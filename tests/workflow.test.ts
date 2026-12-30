import test from "node:test";
import assert from "node:assert/strict";
import {shortlist,selectRows} from "../modules/scout/shortlist.ts";
import {searchDirectory} from "../modules/ai/scout.ts";
import {directoryPlan} from "../modules/scout/recovery.ts";
import {assess} from "../modules/analyst/evidence.ts";
import {evaluate} from "../modules/analyst/decisions.ts";
import {starter,availableMembers,transition,type State} from "../modules/campaign/rules.ts";
import {generate} from "../modules/campaign/generate.ts";
import {problem,afterCommit} from "../modules/platform/errors.ts";
import {activeSession,startSession,endSession} from "../modules/platform/preview.ts";

const row={registration:"TSRE123456",name:"Fixture Solar",locationHint:"Check district",addressClues:{district:"Warangal"},
  directoryPin:"506001",sources:["https://example.org"],status:"Needs review" as const};

test("the assignment goal keeps address-only and mixed-source rows across Scout and Analyst",async()=>{
  const query=directoryPlan("Find 20 reliable solar installers near Warangal and get them to join us.");
  assert.deepEqual(query,{district:"Warangal",count:20});
  const ids=[row.registration,"OSM-WAY-123","WEB0001","PDF2-1-2"];
  const candidates=ids.map(registration=>({...row,registration}));
  const {rows}=searchDirectory(candidates,query!,new Map());
  assert.deepEqual(rows.map(r=>r.registration),ids);
  const runId=crypto.randomUUID();
  const scope=await shortlist(runId,async()=>({step:"search_directory",runId,ids,query,returned:rows.length}));
  assert.ok(scope);
  assert.deepEqual(selectRows(candidates,scope),rows);
  assert.deepEqual(selectRows([{...row,addressClues:{district:"Pune"}}],scope),[]);
});

test("direct claims require matching name, PIN and domain, and still need approval",()=>{
  const hit=assess(row.name,"Fixture Solar. We install rooftop solar panels. Contact private@example.org");
  assert.ok(hit.direct);
  assert.equal(hit.quote,"install rooftop solar");
  const page={source:"https://fixture.example",summary:hit.summary,quote:hit.quote,signals:["Direct installation claim","Directory domain","PIN matches"]};
  const check={name:row.name,kind:"Website",source:page.source,matchedPin:row.directoryPin,summary:hit.summary,pages:[page]};
  const result=evaluate(row,undefined,check);
  assert.equal(result.status,"Strong evidence");
  assert.equal(result.approved,false);
  assert.equal(evaluate(row,undefined,{...check,pages:[{...page,signals:["Direct installation claim"]}]}).total,75);
  const missing=assess(row.name,"Different company");
  assert.equal(evaluate(row,undefined,{...check,summary:missing.summary,pages:[]}).status,"Needs review");
});

test("structured output HTTP 400 retries once without response format, dropping provider detail",async()=>{
  process.env.GROQ_API_KEY="test";
  let attempts=0;
  const result=await generate("groq",[],async(_,options)=>{
    const body=JSON.parse(String(options?.body));
    if(++attempts===1){
      assert.equal(body.response_format.type,"json_object");
      return Response.json({error:{code:"unsupported_parameter",message:"private"}},{status:400});
    }
    assert.equal(body.response_format,undefined);
    return Response.json({choices:[{message:{content:JSON.stringify(starter)}}]});
  });
  assert.equal(attempts,2);
  assert.equal(result.recovery,"unsupported_parameter");
  assert.deepEqual(result.draft,starter);
  assert.doesNotMatch(JSON.stringify(result),/private/);
});

test("post-save audit failure warns without implying rollback and errors stay sanitized",async()=>{
  assert.match(await afterCommit(async()=>{throw Error("private")})??"",/Saved successfully/);
  for(const [reason,status] of [["Provider HTTP 429",429],["Provider HTTP 400",502],["Request timed out",504]] as const)
    assert.equal(problem(Error(reason),"provider").status,status);
  assert.equal(problem(Error("Concurrent update. Reload and retry.")).status,409);
  const failure=problem(Error("private"));
  assert.equal(failure.status,503);
  assert.doesNotMatch(await failure.text(),/private/);
});

test("preview sessions require a real token and logout revokes it",()=>{
  assert.equal(activeSession("1"),false);
  const token=startSession();
  assert.ok(activeSession(token));
  endSession(token);
  assert.equal(activeSession(token),false);
});

test("a replacement cannot reintroduce opted-out or joined recipients",()=>{
  const audience=["a","b","c"].map(id=>({name:id,id,segment:"install" as const}));
  const current:State={version:1,updated:"",status:"Approved",audience,draft:starter,source:"test",
    suppressed:["a"],invites:[{token:"example",segment:"install",memberId:"b",status:"Ignored"}]};
  assert.deepEqual(availableMembers(current,audience),[audience[2]]);
  assert.throws(()=>transition(current,"save",starter,audience),/Audience changed/);
});

import {parseVendorTable} from "../modules/scout/sources/secondary.ts";
import {mergeCandidates} from "../modules/scout/merge.ts";
test("a new vendor table order cannot transfer identity or evidence",async()=>{
  const html=(name:string)=>"<tr><td>"+name+"</td><td>Warangal 506001</td></tr>";
  const parse=(rows:string)=>parseVendorTable("<table>"+rows+"</table>","https://example.org/vendors");
  const first=parse(html("First Solar"))[0];
  const next=parse(html("Second Solar")+html("First Solar"));
  assert.equal(first.registration,next[1].registration);
  assert.notEqual(first.registration,next[0].registration);
  const runId=crypto.randomUUID();
  assert.ok(await shortlist(runId,async()=>({runId,step:"search_directory",query:{count:1,district:"Warangal"},ids:[first.registration],returned:1})));
  const merged=mergeCandidates([first],[{...first,name:"Different Company"}]);
  assert.equal(merged.candidates[0].conflict,true);
});
