import {runJob,sleep} from "../modules/evaluation/retry.ts";
import {remote,audit,readEvents} from "../modules/platform/db.ts";
import {primaryFirst} from "../modules/ai/fallback.ts";
import {cases} from "../modules/evaluation/cases.ts";
import {pending} from "../modules/evaluation/queue.ts";
import {report} from "../modules/evaluation/report.ts";
import {eligible} from "../modules/campaign/store.ts";
import {review,latestChecks} from "../modules/scout/review.ts";
import {assessments} from "../modules/analyst/store.ts";

async function main(){
  console.log(remote()?"Storage: Supabase":"Storage: local data folder");
  const ratings=await assessments((await review()).candidates,await latestChecks());
  const audience=await eligible();
  const {outputs}=report(await readEvents(),audience.length);
  const primary=cases("groq",[...ratings],audience);
  const jobs=pending(primary,outputs);
  console.log(jobs.length,"pending · Groq first, Gemini on failure");
  if(!process.argv.includes("--preview"))for(const [i,job] of jobs.entries()){
    if(i)await sleep(6500);
    try{
      await primaryFirst(async provider=>{
        const current=provider==="groq"?job:cases("gemini",[...ratings],audience)[primary.indexOf(job)];
        console.log(current.id,"running…");
        let failure="";
        const ok=await runJob(current,async(event,attempt,delay)=>{
          failure=event.error??"";
          await audit({...event,at:new Date().toISOString(),caseId:current.id,attempt}).catch(()=>{throw Error("Evaluation storage failed")});
          console.log(current.id,event.error??"ready for hand review","·",((event.elapsedMs??0)/1000).toFixed(1)+"s",delay?"· retry in "+Math.ceil(delay/1000)+"s":"");
        });
        if(!ok)throw Error(failure);
      },async reason=>{
        console.log("Switching this case to Gemini ·",reason);
        await audit({step:"fallback",caseId:job.id,reason,at:new Date().toISOString()});
      });
    }catch{
      console.error("Evaluation paused. Check connectivity, storage and keys before resuming.");
      process.exitCode=1;
      break;
    }
  }
  const summary=report(await readEvents(),audience.length);
  console.log(summary.outputs.size,"saved outputs ·",summary.grades.size,"hand-checked · open /evaluation");
}
main().catch(()=>{
  console.error("Could not read or save evaluation data. Check storage access and connectivity, then resume.");
  process.exitCode=1;
});
