import {activeSearchProvider,discover,guessCandidateDomains,searchHosts,type SearchProvider} from "./discovery.ts";
import {targets} from "./website.ts";
import {directory,type Candidate} from "./tgredco.ts";
import type {Plan} from "../ai/planner.ts";
import type {latestChecks} from "./review.ts";
import {save} from "./refresh.ts";

type Checks=Awaited<ReturnType<typeof latestChecks>>;
export async function enrich(rows:Candidate[],plan:Plan,saved:Checks,force=false,
  tools:{find:typeof discover;search:typeof searchHosts;key:string|SearchProvider|null;folder:string}={
    find:discover,search:searchHosts,key:activeSearchProvider(),folder:"data"
  }){
  const checks=new Map(saved);
  const steps:{source:string;message:string}[]=[];
  const now=Date.now(),deadline=now+(force?30000:14000);
  const eligible=rows.filter(c=>!c.conflict &&
    (c.locationHint===plan.district || c.addressClues?.district===plan.district) &&
    !targets.has(c.registration) &&
    (c.businessDomain || c.directoryPin));
  const last=(c:Candidate)=>{
    const prior=saved.get(c.registration);
    return prior?.name===c.name ? Date.parse(prior.checked)||0 : 0;
  };
  const batch=eligible.filter(c=>force||now-last(c)>86400000)
    .sort((a,b)=>last(a)-last(b)||Number(!!b.businessDomain)-Number(!!a.businessDomain))
    .slice(0,plan.count);
  const used=new Set<string>();
  let changed=false,queries=0;
  async function check(c:Candidate){
    const id=c.registration;
    if(Date.now()>=deadline)return;
    let hosts=c.businessDomain?[c.businessDomain]:[];
    let method:"directory"|"search"|"guess"=c.businessDomain?"directory":"search";
    if(!hosts.length && tools.key){
      if(queries<12){
        queries++;
        try{hosts=await tools.search(c,tools.key)}
        catch{steps.push({source:c.sources[0],message:id+" · Search unavailable"});return}
      }
    }
    if(!hosts.length && c.directoryPin){
      hosts=guessCandidateDomains(c.name);
      method="guess";
    }
    if(hosts.length && hosts.every(host=>used.has(host)))return;
    hosts=hosts.filter(host=>!used.has(host));
    hosts.forEach(host=>used.add(host));
    if(!hosts.length || Date.now()>=deadline)return;
    const result=await tools.find(c,hosts,deadline,undefined,undefined,method);
    if(result){
      changed=true;
      checks.set(id,result);
      steps.push({source:result.source,message:id+" · "+result.discovery+" · "+result.summary});
    }else{
      const prior=saved.get(id);
      if(!prior||prior.kind==="Discovery attempt"){
        checks.set(id,{registration:id,name:c.name,checked:new Date().toISOString(),kind:"Discovery attempt",
          source:c.sources[0],summary:"No corroborated website found"});
        changed=true;
      }
      steps.push({source:c.sources[0],message:id+" · Website unconfirmed or unavailable"});
    }
  }
  for(let i=0;i<batch.length && Date.now()<deadline;i+=4)
    await Promise.all(batch.slice(i,i+4).map(check));
  if(changed)await save(tools.folder,"checks.json",[...checks.values()]);
  if(batch.length>steps.length)steps.push({source:directory,message:"Discovery limit reached. Remaining checks can resume on a later search."});
  return {steps,checks};
}
