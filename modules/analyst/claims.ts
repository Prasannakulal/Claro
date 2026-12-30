import {models,type Provider} from "../ai/planner.ts";
import type {Check} from "../scout/review.ts";

// Restrict the vocabulary before anything from a website reaches a model.
const servicePhrase=/\b(?:we|our team) (?:provide|offer|perform|undertake|specialize in|specialise in|deliver) (?:turnkey |residential |commercial )?(?:rooftop )?solar (?:panel |pv |system )?(?:installation(?:s)?(?: and commissioning)?|EPC(?: services| projects)?)\b/i;
export function excludedClaim(line:string){
  return /\b(?:no|not|never|without|cannot|if|unless|third.party|discontinued|unavailable|previously|training|courses?|jobs?|guides?|consulting|only|don['’]t)\b|\?/i.test(line);
}
export function serviceExcerpt(line:string){
  if(excludedClaim(line))return;
  return line.match(servicePhrase)?.[0];
}

export function reviewable(checks:Map<string,Check>,ids:string[]){
  return ids.flatMap(id=>{
    const check=checks.get(id);
    if(!check||check.kind!=="Website"||check.discovery==="Domain probe")return [];
    return (check.pages??[]).filter(page=>page.summary.startsWith("Name match") &&
      page.quote && serviceExcerpt(page.quote)===page.quote &&
      !page.signals.some(s=>s.startsWith("Direct ")) &&
      (page.signals.includes("PIN matches")||page.signals.includes("District matches")) &&
      (check.discovery==="Web search"||page.signals.includes("Directory domain")||page.signals.includes("Business domain matches")));
  }).slice(0,25);
}

export async function classify(provider:Provider,key:string,pages:ReturnType<typeof reviewable>,send=fetch){
  const input=pages.map(({quote},id)=>({id,quote}));
  if(!input.length||input.length>25||input.some(p=>!p.quote||serviceExcerpt(p.quote)!==p.quote))throw Error("Invalid evidence");
  const model=models[provider];
  const tool={name:"extract_services",description:"Identify the service explicitly offered in each excerpt.",
    parameters:{type:"object",properties:{claims:{type:"array",items:{type:"object",
      properties:{id:{type:"integer"},service:{type:"string",enum:["install","epc","unclear"]}},
      required:["id","service"]}}},required:["claims"]}};
  const result=await send(model.url,{method:"POST",redirect:"error",signal:AbortSignal.timeout(9000),
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},
    body:JSON.stringify({model:model.id,messages:[
      {role:"system",content:"Classify each exact service excerpt once. Use install for installation work, epc for engineering procurement and construction, unclear for ambiguous statements. Never infer missing services."},
      {role:"user",content:JSON.stringify(input)}],tools:[{type:"function",function:tool}],tool_choice:"required",max_completion_tokens:1600})});
  if(!result.ok)throw Error("HTTP "+result.status);
  const data=await result.json();
  const prompt=data.usage?.prompt_tokens,completion=data.usage?.completion_tokens;
  const metering=Number.isSafeInteger(prompt)&&Number.isSafeInteger(completion)&&prompt>=0&&completion>=0?
    {prompt,completion,estimatedUSD:(prompt*model.input+completion*model.output)/1e6}:null;
  try{
    const calls=data.choices[0].message.tool_calls;
    if(calls.length!==1||calls[0].function.name!==tool.name)throw Error();
    const {claims}=JSON.parse(calls[0].function.arguments);
    if(!Array.isArray(claims)||claims.length!==input.length)throw Error();
    const labels=new Map<number,string>();
    for(const {id,service} of claims){
      if(!Number.isInteger(id)||!input[id]||labels.has(id))throw Error();
      const supported=/\bEPC\b/i.test(input[id].quote!)?"epc":"install";
      if(service!==supported&&service!=="unclear")throw Error();
      labels.set(id,service);
    }
    return {labels,metering};
  }catch{return {labels:null,metering}}
}
