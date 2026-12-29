import {keyIssue,models,type Provider} from "../ai/planner.ts";
import {outcomes} from "../onboarding/testers.ts";
import type {State} from "./rules.ts";

export async function learn(provider:Provider,state:State,send=fetch){
  const counts=outcomes(state);
  if(state.status!=="Approved"||!counts.some(c=>c.joined+c.openedOnly+c.optedOut))
    throw Error("Record tester feedback before requesting a suggestion.");
  const model=models[provider];
  const key=process.env[model.key]?.trim()||"";
  const issue=keyIssue(provider,key);
  if(issue)throw Error(issue);
  const prompt="Review these tiny test counts for a solar partner signup campaign. Installation teams receive training and EPC firms receive a handover kit. Suggest one specific experiment for the next invitation and one success metric in under 70 words. No causal claims, no contact with opt-outs, no promises. Pending means unknown. "+JSON.stringify({current:counts,previous:state.history?.slice(-3)});
  const res=await send(model.url,{method:"POST",redirect:"error",signal:AbortSignal.timeout(45000),
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},
    body:JSON.stringify({model:model.id,messages:[{role:"user",content:prompt}],max_completion_tokens:1400})});
  if(!res.ok)throw Error("Provider HTTP "+res.status);
  const data=await res.json();
  const input=data.usage?.prompt_tokens,output=data.usage?.completion_tokens;
  const usage=Number.isSafeInteger(input)&&Number.isSafeInteger(output)?{input,output,estimatedUSD:(input*model.input+output*model.output)/1e6}:null;
  const advice=data.choices?.[0]?.message?.content;
  return {counts,model:model.id,usage,advice:typeof advice==="string"?advice.trim().slice(0,900):""};
}
