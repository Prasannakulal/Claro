import {searchProviders,discover,guessCandidateDomains,searchHosts,type SearchProvider} from "./discovery.ts";
import {targets} from "./website.ts";
import {directory,type Candidate} from "./tgredco.ts";
import type {Plan} from "../ai/planner.ts";
import {inDistrict} from "../ai/scout.ts";
import type {Check} from "./review.ts";
import {save} from "./refresh.ts";
import {readSite,research} from "./research.ts";
import {fresh,limits} from "../orchestrator/plan.ts";

export function researchBudget(ms=limits.researchMs){
  return {deadline:Date.now()+ms,used:new Set<string>(),queries:0};
}
export function due(c:Candidate,check?:Check){
  return !check || check.name!==c.name || !(fresh(check.retryAt,1) ||
    fresh(check.checked,check.kind==="Website"?7:1));
}
export function canResearch(c:Candidate){
  return !!c.serviceZone||targets.has(c.registration)||!!c.businessDomain||!!c.directoryPin;
}
export function discoveryTools(){
  const [primary,...backups]=searchProviders();
  return {find:discover,search:searchHosts,key:(primary??null) as SearchProvider|null,backups,folder:"data",site:readSite};
}

export async function enrich(rows:Candidate[],plan:Plan,saved:Map<string,Check>,force=false,
  tools:{find:typeof discover;search:typeof searchHosts;key:string|SearchProvider|null;backups?:SearchProvider[];folder:string;site?:typeof readSite}=discoveryTools(),
  budget=researchBudget(force?30000:14000)){
  const checks=new Map(saved);
  const steps:{source:string;message:string}[]=[];
  const batch=rows.filter(c=>inDistrict(c,plan.district)&&canResearch(c)&&(force||due(c,saved.get(c.registration))))
    .slice(0,plan.count);
  const attempted:string[]=[];
  async function check(c:Candidate){
    if(Date.now()>=budget.deadline)return;
    const id=c.registration;
    attempted.push(id);
    const prior=saved.get(id);
    const curated=targets.get(id);
    let result:Check|undefined;
    let reason="Website unconfirmed or unavailable";
    try{
      if(curated){
        result=await research(c,async(reg,index)=>{
          if(Date.now()>=budget.deadline)throw Error("Time limit");
          return (tools.site??readSite)(reg,index);
        },{pin:c.directoryPin,domain:c.businessDomain,plot:c.addressClues?.plot});
        if(result?.pages?.some(p=>p.summary.startsWith("Name match")&&p.signals.includes("PIN matches")))
          result.matchedPin=c.directoryPin;
      }else{
        let hosts=c.businessDomain?[c.businessDomain]:[];
        let method:"directory"|"search"|"guess"=c.businessDomain?"directory":"search";
        if(!hosts.length && tools.key && budget.queries<limits.searches){
          for(const provider of [tools.key,...(tools.backups??[])]){
            if(budget.queries>=limits.searches||Date.now()>=budget.deadline)break;
            budget.queries++;
            try{hosts=await tools.search(c,provider);break}
            catch{
              const name=typeof provider==="string"?"Search":provider.provider;
              steps.push({source:c.sources[0],message:id+" · "+name+" unavailable"});
            }
          }
        }
        if(!hosts.length && c.directoryPin){
          hosts=guessCandidateDomains(c.name);
          method="guess";
        }
        hosts=hosts.filter(host=>!budget.used.has(host));
        hosts.forEach(host=>budget.used.add(host));
        if(hosts.length && Date.now()<budget.deadline)
          result=await tools.find(c,hosts,budget.deadline,undefined,undefined,method);
      }
    }catch{reason="Source unavailable"}
    if(result){
      checks.set(id,result);
      steps.push({source:result.source,message:id+" · "+(result.discovery??"Curated website")+" · "+result.summary});
    }else{
      const now=new Date().toISOString();
      // A retry timestamp must never make old evidence look freshly verified.
      checks.set(id,prior?.name===c.name&&prior.kind==="Website"?(fresh(prior.checked)?prior:{...prior,retryAt:now}):
        {registration:id,name:c.name,checked:now,kind:"Discovery attempt",source:c.sources[0],summary:"No corroborated website found"});
      steps.push({source:curated??c.sources[0],message:id+" · "+reason});
    }
  }
  for(let i=0;i<batch.length && Date.now()<budget.deadline;i+=limits.concurrency)
    await Promise.all(batch.slice(i,i+limits.concurrency).map(check));
  if(attempted.length)await save(tools.folder,"checks.json",[...checks.values()]);
  if(batch.length>attempted.length)steps.push({source:directory,message:"Discovery limit reached. Remaining checks can resume on a later search."});
  return {steps,checks,attempted};
}
