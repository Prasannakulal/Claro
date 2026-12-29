import {models,keyIssue,type Provider} from "../ai/planner.ts";
import type {Assessment} from "./score.ts";

export const actions={
  identity:"Confirm the legal entity against a second register.",
  address:"Check which office serves the district.",
  service:"Look for a recent installation or commissioning record.",
  capacity:"Check current service area and available crews."
};

export function options(a:Assessment) {
  const choices:(keyof typeof actions)[]=[];
  if(a.flags.length || a.identity!=="legal") choices.push("identity");
  if(!a.locationConfirmed) choices.push("address");
  if(a.service!=="install"&&a.service!=="epc") choices.push("service");
  if(!choices.length) choices.push("capacity");
  return choices;
}

export async function advise(provider:Provider, key:string, rows:[string,Assessment][], send=fetch,timeout=45000) {
  const issue=keyIssue(provider,key);
  if(issue) throw Error(issue);
  if(!rows.length || rows.length>25) throw Error("Expected 1–25 evidence reviews");
  const model=models[provider];
  // Only structured facts and disposable row numbers enter the prompt.
  const input=rows.map(([,a],id)=>({id,identity:a.identity,service:a.service,
    pinMatches:a.same,locationConfirmed:a.locationConfirmed,flags:a.flags,allowed:options(a)}));
  const tool={name:"prioritize_checks",description:"Select one next check per row.",
    parameters:{type:"object",properties:{checks:{type:"array",items:{type:"object",
      properties:{id:{type:"integer"},action:{type:"string",enum:Object.keys(actions)}},required:["id","action"]}}},
      required:["checks"]}};
  const res=await send(model.url,{method:"POST",redirect:"error",signal:AbortSignal.timeout(timeout),
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},
    body:JSON.stringify({model:model.id,messages:[
      {role:"system",content:"For each solar supplier pick the most useful next verification action from its allowed list. Prioritize inconsistent addresses and identities. Return all IDs exactly once."},
      {role:"user",content:JSON.stringify(input)}],tools:[{type:"function",function:tool}],tool_choice:"required",max_completion_tokens:2048})});
  if(!res.ok) throw Error("HTTP "+res.status);
  const data=await res.json();
  const calls=data.choices?.[0]?.message?.tool_calls;
  const suggestions:Record<string,string>={};
  const usage=data.usage;
  const prompt=usage?.prompt_tokens,completion=usage?.completion_tokens;
  const metering=Number.isSafeInteger(prompt)&&Number.isSafeInteger(completion)?
    {prompt,completion,estimatedUSD:(prompt*model.input+completion*model.output)/1e6}:null;
  try {
    if(calls?.length!==1 || calls[0].function.name!==tool.name) throw Error();
    const {checks}=JSON.parse(calls[0].function.arguments);
    if(!Array.isArray(checks)||checks.length!==rows.length) throw Error();
    for(const {id,action} of checks) {
      if(!Number.isInteger(id)||!input[id]?.allowed.includes(action)) throw Error();
      const registration=rows[id][0];
      if(suggestions[registration]) throw Error();
      suggestions[registration]=actions[action as keyof typeof actions];
    }
    return {suggestions,metering};
  } catch {return {suggestions:null,metering}}
}
