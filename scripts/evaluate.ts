import {runJob,sleep} from "../modules/evaluation/retry.ts";
import {audit,readEvents} from "../modules/platform/db.ts";
import {models,keyIssue} from "../modules/ai/planner.ts";
import {cases} from "../modules/evaluation/cases.ts";
import {report} from "../modules/evaluation/report.ts";
import {eligible} from "../modules/campaign/store.ts";
import {review,latestChecks} from "../modules/scout/review.ts";
import {assessments} from "../modules/analyst/store.ts";

const ratings=await assessments((await review()).candidates,await latestChecks());
const audience=await eligible();
const {outputs}=report(await readEvents(),audience.length);
await Promise.all((["groq","gemini"] as const).map(async provider=>{
  const jobs=cases(provider,[...ratings],audience).filter(j=>!outputs.has(j.id));
  console.log(provider,jobs.length,"pending");
  if(!jobs.length||process.argv.includes("--preview"))return;
  const issue=keyIssue(provider,process.env[models[provider].key]);
  if(issue){console.error(issue);process.exitCode=1;return}
  for(const [i,job] of jobs.entries()){
    if(i)await sleep(6500);
    console.log(job.id,"running…");
    const ok=await runJob(job,async(event,attempt,delay)=>{
      await audit({...event,at:new Date().toISOString(),caseId:job.id,attempt});
      console.log(job.id,event.error??"ready for hand review","·",((event.elapsedMs??0)/1000).toFixed(1)+"s",delay?"· retry in "+Math.ceil(delay/1000)+"s":"");
    });
    if(!ok){
      console.error(provider,"paused. Rerun npm run evaluate later to resume.");
      process.exitCode=1;
      break;
    }
  }
}));
const summary=report(await readEvents(),audience.length);
console.log(summary.outputs.size,"saved outputs ·",summary.grades.size,"hand-checked · open /evaluation");
