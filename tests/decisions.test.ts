import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {parseDirectory} from "../modules/scout/tgredco.ts";
import {decide,evaluate,ReviewError} from "../modules/analyst/decisions.ts";
import {assessments,saveDecision} from "../modules/analyst/store.ts";
const c=parseDirectory([{page:1,text:"TSRE100000\nFixture Energy Pvt Ltd\nHyderabad 500001"}]).candidates[0];
const fields={version:0,action:"Approved",name:c.name,page:c.sources[0],note:"Checked supplier identity and installation services",
  source:"https://example.org/services",confirmed:true,service:"install",pdfPin:"500001",webPin:"500001"};

test("record human checks separately from strong evidence and prevent stale approval",()=>{
  const entry=decide(c,undefined,undefined,{...fields,actor:"forged",total:12},"reviewer");
  const result=evaluate(c,entry);
  assert.equal(result.history[0].actor,"reviewer");
  assert.equal(result.total,100);
  assert.equal(result.approved,true);
  assert.equal(evaluate(c,result.history[0].evidence).approved,false);
  assert.equal(evaluate({...c,conflict:true},entry).approved,false);
  assert.equal(evaluate({...c,name:"Another supplier"},entry).approved,false);
  assert.throws(()=>decide(c,entry,undefined,fields,"reviewer"),ReviewError);
});
test("require verified identity, safe evidence, matching postal codes and service",()=>{
  for(const patch of [{source:"javascript:alert(1)"},{source:"https://user:pass@example.org"},{confirmed:false},
    {service:"unknown"},{note:" "},{webPin:"500002"},{pdfPin:"",webPin:""},{action:"anything"}])
    assert.throws(()=>decide(c,undefined,undefined,{...fields,...patch},"reviewer"),ReviewError);
  assert.throws(()=>decide({...c,conflict:true},undefined,undefined,fields,"reviewer"),ReviewError);
});
test("save review history and withdraw campaign eligibility after a new decision",async t=>{
  const folder=await mkdtemp(join(tmpdir(),"review-"));
  t.after(()=>rm(folder,{force:true,recursive:true}));
  const checks=new Map();
  for(const [version,action] of ["Needs more research","Approved","Rejected"].entries()){
    await saveDecision(c,checks,{...fields,version,action},"reviewer",folder);
    const row=(await assessments([c],checks,folder)).get(c.registration)!;
    assert.equal(row.history.length,version+1);
    assert.equal(row.decision,action);
    assert.equal(row.approved,action==="Approved");
  }
});
