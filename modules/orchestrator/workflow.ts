import {classify,reviewable} from "../analyst/claims.ts";
import {advise} from "../analyst/advisor.ts";
import {primaryFirst} from "../ai/fallback.ts";
import {failureLabel} from "../evaluation/retry.ts";
import {assessments} from "../analyst/store.ts";
import {inDistrict} from "../ai/scout.ts";
import type {Plan} from "../ai/planner.ts";
import {review,latestChecks} from "../scout/review.ts";
import {mergeCandidates} from "../scout/merge.ts";
import {directory,parserVersion,type Candidate} from "../scout/tgredco.ts";
import {targets} from "../scout/website.ts";
import {refreshDirectory,loadPDF,save} from "../scout/refresh.ts";
import {agencyPDF,fetchAgencies} from "../scout/sources/msedcl.ts";
import {fetchSecondaryDirectory} from "../scout/sources/secondary.ts";
import {scoutOverpass} from "../scout/sources/overpass.ts";
import {canResearch,discoveryTools,due,enrich,researchBudget} from "../scout/enrich.ts";
import {executionPlan,fresh,limits} from "./plan.ts";

type Step={source:string;message:string};
type Log=(step:string,details:object)=>Promise<void>;
export function workflowTools(){
  return {pdf:loadPDF,secondary:(url:string,district:string)=>url===agencyPDF?fetchAgencies(district):fetchSecondaryDirectory(url),maps:scoutOverpass,web:discoveryTools()};
}

export async function runWorkflow(query:Plan,force:boolean,log:Log,tools=workflowTools(),useAdvisor=false){
  const plan=executionPlan(query,force);
  await log("research_plan",plan);
  let [catalog,checks]=await Promise.all([review(),latestChecks()]);
  const steps:Step[]=[];
  const local=()=>catalog.candidates.filter(c=>inDistrict(c,query.district));
  let ratings=await assessments(local(),checks);
  const qualified=()=>local().filter(c=>ratings.get(c.registration)?.proposed);
  const enough=()=>qualified().length>=query.count;
  const imported=catalog.refreshedAt??catalog.label.match(/\d{4}-\d{2}-\d{2}$/)?.[0];
  const stale=!fresh(imported)|| (catalog.parserVersion!==parserVersion && catalog.candidates.some(c=>c.sources.some(url=>url.startsWith(directory))));
  await log("cache",{matches:local().length,qualified:qualified().length,stale});
  const persist=()=>save("data","results.json",catalog);
  if(plan.telangana && (force||stale||!local().length)){
    await log("fetch_directory",{source:directory});
    const update=await refreshDirectory(query,catalog,tools.pdf);
    if(catalog!==update.catalog){
      catalog=update.catalog;
      await persist();
      ratings=await assessments(local(),checks);
    }
    steps.push(...update.steps);
    await log("refresh",update.steps[0]);
  }
  async function merge(step:string,result:{candidates:Candidate[];step:Step}){
    steps.push(result.step);
    const candidates=result.candidates.filter(c=>inDistrict(c,query.district));
    if(candidates.length){
      const merged=mergeCandidates(catalog.candidates,candidates);
      catalog={...catalog,candidates:merged.candidates,duplicates:(catalog.duplicates??0)+merged.duplicatesMerged,
        label:catalog.candidates.length?catalog.label:"Public business listings"};
      await persist();
      ratings=await assessments(local(),checks);
      await log("merge",{source:result.step.source,added:merged.added,duplicatesMerged:merged.duplicatesMerged});
    }
    await log(step,{...result.step,matching:candidates.length});
  }
  if(force||!enough()){
    await log("fetch_secondary",{source:plan.secondary});
    await merge("secondary_source",await tools.secondary(plan.secondary,query.district));
  }
  const budget=researchBudget();
  const attempted=new Set<string>();
  const queue=()=>local().filter(c=>{
    const a=ratings.get(c.registration);
    return !attempted.has(c.registration)&&canResearch(c)&&a?.decision!=="Rejected"&&
      (force||(!a?.proposed&&due(c,checks.get(c.registration))));
  }).sort((a,b)=>{
    const priority=(c:Candidate)=>Number(targets.has(c.registration))*2+Number(!!c.businessDomain);
    return priority(b)-priority(a);
  });
  let triedMap=false;
  for(let round=1;round<=limits.rounds;round++){
    if((enough()&&(!force||round>1))||attempted.size>=limits.records||Date.now()>=budget.deadline)break;
    const missing=Math.max(1,query.count-qualified().length);
    if(!triedMap&&!enough()&&(local().length<query.count||queue().length<missing||round===limits.rounds)){
      triedMap=true;
      await log("fetch_map",{district:query.district,missing});
      await merge("overpass_scout",await tools.maps(query.district,Math.min(50,missing*2)));
      if(enough()&&!force)break;
    }
    const batch=queue().slice(0,Math.min(limits.records-attempted.size,Math.max(5,force?query.count:missing*2)));
    if(!batch.length)break;
    await log("research_start",{round,count:batch.length});
    const extra=await enrich(batch,{...query,count:batch.length},checks,force,tools.web,budget);
    for(const id of extra.attempted)attempted.add(id);
    steps.push(...extra.steps);
    const savedChecks=checks;
    checks=extra.checks;
    const updated=extra.attempted.filter(id=>savedChecks.get(id)!==checks.get(id)&&!checks.get(id)?.retryAt);
    const pages=useAdvisor?reviewable(checks,updated):[];
    if(pages.length && Date.now()<budget.deadline){
      await log("claims_start",{count:pages.length});
      const fallbacks:string[]=[];
      const response=await primaryFirst((provider,key)=>classify(provider,key,pages),
        async reason=>{fallbacks.push(reason)})
        .catch(error=>({failure:failureLabel(error)}));
      for(const reason of fallbacks)await log("fallback",{task:"claims",reason});
      if("failure" in response || !response.result.labels){
        await log("claims","failure" in response?{error:response.failure}:
          {model:response.model,metering:response.result.metering,error:"Invalid classifications"});
        steps.push({source:pages[0].source,message:"AI service check unavailable. Review the quoted evidence in Analyst."});
      }else{
        let accepted=0;
        for(const [index,label] of response.result.labels){
          if(label==="unclear")continue;
          pages[index].signals.push(label==="install"?"Direct installation claim":"Direct EPC claim","AI classified service");
          accepted++;
        }
        if(accepted)await save(tools.web.folder,"checks.json",[...checks.values()]);
        await log("claims",{model:response.model,metering:response.result.metering,accepted,count:pages.length});
      }
    }
    ratings=await assessments(local(),checks);
    await log("website_discovery",{round,attempted:extra.attempted,steps:extra.steps,
      searches:budget.queries,qualified:qualified().length});
    if(!extra.attempted.length)break;
  }
  // Rank actionable matches first. Keep weaker candidates visible for inspection.
  const matches=local();
  const rank=(c:Candidate)=>{
    const a=ratings.get(c.registration)!;
    return a.decision==="Rejected"?-1:a.total+(a.proposed?101:0);
  };
  const rows=matches.sort((a,b)=>rank(b)-rank(a)).slice(0,query.count).map(c=>{
    const a=ratings.get(c.registration)!;
    const website=a.live?.summary.startsWith("Name match")?a.live.source:a.review?.urls[0];
    return {...c,website,score:a.total,status:a.status,proposed:a.proposed,decision:a.decision};
  });
  const verified=rows.filter(c=>c.proposed).length;
  const shortfall=query.count-verified;
  // Never give the model raw source text, links, contacts or approval authority.
  const gaps=rows.filter(c=>!c.proposed&&c.decision!=="Rejected").slice(0,25)
    .map(c=>[c.registration,ratings.get(c.registration)!] as [string,NonNullable<ReturnType<typeof ratings.get>>]);
  let suggestions:Record<string,string>|null=null;
  if(useAdvisor&&gaps.length){
    await log("analyst_start",{count:gaps.length});
    const fallbacks:string[]=[];
    const response=await primaryFirst((provider,key)=>advise(provider,key,gaps,fetch,12000),
      async reason=>{fallbacks.push(reason)}).catch(error=>({failure:failureLabel(error)}));
    for(const reason of fallbacks)await log("fallback",{reason,task:"analyst"});
    if("failure" in response)await log("analyst",{error:response.failure});
    else{
      suggestions=response.result.suggestions;
      await log("analyst",{model:response.model,...response.result,ids:gaps.map(([id])=>id)});
    }
  }
  const limited=attempted.size>=limits.records||Date.now()>=budget.deadline;
  const discoverySummary=verified+" of "+query.count+" requested suppliers qualify for a draft. "+
    attempted.size+" website checks attempted."+(shortfall?(limited?" Research limit reached.":" More evidence is needed."):"");
  await log("score",{assessed:ratings.size,shortlisted:rows.length,verified,shortfall,
    decisions:rows.map(c=>({id:c.registration,score:c.score,status:c.status,decision:c.decision,proposed:c.proposed}))});
  await log("search_directory",{query,ids:rows.map(c=>c.registration),matches:matches.length,
    returned:rows.length,source:catalog.label,verified,shortfall});
  return {query,rows,suggestions,matches:matches.length,verified,shortfall,steps,discoverySummary,source:catalog.label};
}
