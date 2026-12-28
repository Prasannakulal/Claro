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
for(const provider of ["groq","gemini"] as const){
  const jobs=cases(provider,[...ratings],audience).filter(j=>!outputs.has(j.id));
  console.log(provider,jobs.length,"pending");
  if(!jobs.length||process.argv.includes("--preview"))continue;
  const issue=keyIssue(provider,process.env[models[provider].key]);
  if(issue){console.error(issue);process.exitCode=1;continue}
  for(const job of jobs){
    const event=await job.execute();
    await audit({...event,at:new Date().toISOString(),caseId:job.id});
    console.log(job.id,event.error??"ready for hand review");
    if(event.error){process.exitCode=1;break}
    await new Promise(resolve=>setTimeout(resolve,2100));
  }
}
