import {feedback} from "../onboarding/testers.ts";
import {models,keyIssue,type Provider} from "../ai/planner.ts";
import {fields,segments,type Member,type State} from "./rules.ts";

export async function generate(provider:Provider,audience:Member[],send=fetch,state?:State) {
  const model=models[provider];
  const key=process.env[model.key]?.trim()||"";
  const issue=keyIssue(provider,key);
  if(issue)throw Error(issue);
  const counts=segments.map(s=>s+"="+audience.filter(m=>m.segment===s).length).join(", ");
  const results=state?feedback(state):[];
  const learning=results.length?" Use these aggregate tester counts from oldest to newest to try one change in the next invitation. Pending means unknown. Avoid causal claims. Explain the test in the reason field without numbers. "+JSON.stringify(results):"";
  const prompt=`Return one JSON object with keys install and epc. Each contains exactly these string keys: ${fields.join(", ")}, plus reward (integer INR 1 to 1000). Combined reward budget <=50000 across ${counts}.
Write different WhatsApp invitations for consenting solar network testers. For install, offer technical training for crews. For epc, offer a project handover kit. Write angle, reason, english and followUp in English. Write telugu and followUpTe in Telugu script. Explain why the offer fits. Use 5 to 350 characters per string. Avoid digits, links, company names, urgency, guarantees and income claims. The app adds the amount, test disclaimer and opt out. Use distinct text for each group and follow-up. Output JSON only.`+learning;
  const signal=AbortSignal.timeout(60000);
  async function request(json:boolean){
    return send(model.url,{method:"POST",redirect:"error",signal,
      headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},
      body:JSON.stringify({model:model.id,messages:[{role:"user",content:prompt}],
        ...(json?{response_format:{type:"json_object"}}:{}),max_completion_tokens:4096})});
  }
  let response=await request(true);
  let recovery:string|undefined;
  if(response.status===400){
    // Some endpoints reject structured response options. Retry once without them.
    const body=await response.json().catch(()=>null);
    const code=body?.error?.code;
    recovery=["invalid_request_error","json_validate_failed","unsupported_parameter","invalid_value"].includes(code)?code:"HTTP 400";
    response=await request(false);
  }
  if(!response.ok)throw Error("Provider HTTP "+response.status);
  const data=await response.json();
  const message=data.choices?.[0]?.message;
  const input=data.usage?.prompt_tokens,output=data.usage?.completion_tokens;
  const usage=Number.isSafeInteger(input)&&Number.isSafeInteger(output)?{input,output,estimatedUSD:(model.input*input+model.output*output)/1e6}:null;
  let draft=null;
  const calls=message?.tool_calls;
  const raw=calls?.length===1&&calls[0]?.function?.name==="draft_campaign"?calls[0].function.arguments:message?.content;
  if(typeof raw==="string"&&data.choices[0].finish_reason!=="length"){
    try{draft=JSON.parse(raw)}catch{/* Validation rejects missing or malformed drafts. */}
  }
  return {draft,usage,source:model.id,recovery,feedbackRounds:results.length};
}
