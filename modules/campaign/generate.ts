import {models,keyIssue,type Provider} from "../ai/planner.ts";
import {fields,segments,type Member} from "./rules.ts";

export async function generate(provider:Provider,audience:Member[],send=fetch) {
  const model=models[provider];
  const key=process.env[model.key]?.trim()||"";
  const issue=keyIssue(provider,key);
  if(issue)throw Error(issue);
  const offer={type:"object",properties:{reward:{type:"integer",minimum:1,maximum:1000},
    ...Object.fromEntries(fields.map(k=>[k,{type:"string"}]))},required:[...fields,"reward"]};
  const tool={name:"draft_campaign",description:"Prepare both campaign segments",parameters:{
    type:"object",properties:{install:offer,epc:offer},required:segments}};
  const counts=segments.map(s=>s+"="+audience.filter(m=>m.segment===s).length).join(", ");
  const prompt=`Draft two different WhatsApp invitations to a solar partner network for consenting testers. install: offer technical training for installer crews. epc: offer a handover kit for solar project contractors. Set integer reward value in INR per recipient, max 1000, total <=50000 across ${counts}. Provide angle and reason in English, english invitation and followUp, telugu invitation and followUpTe in Telugu script. Keep each under 350 characters. No numbers in any text, links, company names, urgency or earnings promises. Amounts, test disclaimer and opt out are appended separately. Call draft_campaign once.`;
  const response=await send(model.url,{method:"POST",redirect:"error",signal:AbortSignal.timeout(60000),
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},
    body:JSON.stringify({model:model.id,messages:[{role:"user",content:prompt}],tools:[{type:"function",function:tool}],tool_choice:"required",max_completion_tokens:3200})});
  if(!response.ok)throw Error("Provider HTTP "+response.status);
  const data=await response.json();
  const calls=data.choices?.[0]?.message?.tool_calls;
  const input=data.usage?.prompt_tokens,output=data.usage?.completion_tokens;
  const usage=Number.isSafeInteger(input)&&Number.isSafeInteger(output)?{input,output,estimatedUSD:(model.input*input+model.output*output)/1e6}:null;
  let draft=null;
  if(calls?.length===1&&calls[0]?.function?.name===tool.name){
    try{draft=JSON.parse(calls[0].function.arguments)}catch{}
  }
  return {draft,usage,source:model.id};
}
