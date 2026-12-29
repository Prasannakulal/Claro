import {test} from "node:test";
import assert from "node:assert/strict";
import {configured,directoryPlan,example,failure,goalIssue} from "../modules/scout/recovery.ts";
import {primaryFirst} from "../modules/ai/fallback.ts";

test("preview search recognizes explicit goals and both supported districts",()=>{
  assert.equal(configured({}),false);
  assert.equal(configured({GROQ_API_KEY:"test"}),true);
  assert.deepEqual(directoryPlan(example),{district:"Hyderabad",count:10});
  assert.deepEqual(directoryPlan("Show me 5 solar panel installers near Medchal-Malkajgiri."),{district:"Medchal–Malkajgiri",count:5});
  assert.deepEqual(directoryPlan("Find 10 solar installers in Visakhapatnam"),{district:"Visakhapatnam",count:10});
  assert.deepEqual(directoryPlan("Hyderabad"),{district:"Hyderabad",count:20});
});
test("directory lookup never widens an ambiguous, invalid or filtered goal",()=>{
  for(const goal of ["near me","Mumbai","Find 51 solar installers in Hyderabad","Find 0 solar installers in Hyderabad","Hyderabad and Medchal","Hyderabad but exclude installers","Find 10 solar installers in Hyderabad and email them"]){
    assert.equal(directoryPlan(goal),null);
  }
  for(const goal of ["","near me","Mumbai","Find 51 solar installers in Hyderabad","Find 0 solar installers in Hyderabad"])
    assert.ok(goalIssue(goal));
  assert.equal(goalIssue(example),undefined);
});
test("errors distinguish storage from providers and omit private details",()=>{
  for(const [source,code] of [["HTTP 429","RATE_LIMIT"],["HTTP 401","CREDENTIALS"],["HTTP 503","UNAVAILABLE"],["Request timed out","TIMEOUT"],["private","RESPONSE"]]){
    const e=Error(source);
    assert.equal(failure("planning",e).code,code);
    assert.equal(failure("save",e).code,"SAVE");
    assert.equal(failure("directory",e).code,"DIRECTORY");
    assert.doesNotMatch(failure("planning",e).message,/private/);
  }
});
test("an unconfigured backup preserves the primary rate limit for recovery",async()=>{
  await assert.rejects(primaryFirst(async()=>{throw Error("HTTP 429")},async()=>assert.fail(),{GROQ_API_KEY:"test"}),/429/);
});
