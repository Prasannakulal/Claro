// Read-only evidence audit. Never writes to the source files or grades outputs.
import {readFile} from "node:fs/promises";
import {readPages} from "../modules/scout/pdf.ts";
import {parseDirectory,directory} from "../modules/scout/tgredco.ts";
import {review,latestChecks} from "../modules/scout/review.ts";
import {inDistrict} from "../modules/ai/scout.ts";
import {assessments} from "../modules/analyst/store.ts";
import {readEvents,remote} from "../modules/platform/db.ts";
import {report} from "../modules/evaluation/report.ts";
import {goalIssue} from "../modules/scout/recovery.ts";
import {budget,starter} from "../modules/campaign/rules.ts";
import {eligible} from "../modules/campaign/store.ts";

async function audit(){
  if(remote())throw Error("Local preview required");
  const pages=await readPages(await readFile("data/tgredco.pdf"));
  const parsed=parseDirectory(pages);
  const {candidates}=await review();
  const byId=new Map(candidates.map(c=>[c.registration,c]));
  const drift=parsed.candidates.filter(row=>{
    const c=byId.get(row.registration);
    return !c||row.name!==c.name||row.directoryPin!==c.directoryPin||
      !row.sources.every(url=>c.sources.includes(url));
  });
  const invalid=candidates.filter(c=>!c.sources.length||c.sources.some(url=>URL.parse(url)?.protocol!=="https:")||
    (c.sources.some(url=>url.startsWith(directory))&&!parsed.candidates.some(p=>p.registration===c.registration)));
  const checks=await latestChecks();
  const scores=await assessments(candidates,checks);
  const leads=await eligible();
  console.log("PDF pages",pages.length,"· registrations",parsed.candidates.length,"· import notices",parsed.issues.length);
  console.log("Saved businesses",candidates.length,"· duplicate IDs",candidates.length-byId.size,"· PDF differences",drift.length,"· invalid sources",invalid.length);
  const reviewed=[...scores.values()].filter(a=>a.review);
  console.log("Evidence comparisons",reviewed.length,"· flagged",reviewed.filter(a=>a.flags.length).length,
    "· strong",reviewed.filter(a=>a.status==="Strong evidence").length,"· eligible",leads.length);
  for(const [district,count] of [["Hyderabad",10],["Warangal",20]] as const){
    const local=candidates.filter(c=>inDistrict(c,district));
    const audience=leads.filter(m=>local.some(c=>c.registration===m.id)).slice(0,count);
    console.log(district,"· candidates",local.length,"· eligible",audience.length,"· shortfall",count-audience.length,
      "· template budget INR",budget(starter,audience));
  }
  const stats=report(await readEvents(),leads.length);
  const samples=[...stats.outputs.values()];
  console.log("Saved outputs",samples.length,"· distinct prompts",new Set(samples.map(s=>JSON.stringify([s.task,s.prompt]))).size,
    "· hand-reviewed",stats.grades.size,"· remaining",Math.max(0,25-stats.grades.size));
  console.log("Recorded USD",stats.total.usd.toFixed(8),"· incomplete usage",stats.total.unknown,
    "· operating USD per eligible lead",stats.perLead?.toFixed(8)??"unavailable");
  for(const s of samples){
    if(s.task==="Scout"&&goalIssue(s.prompt)&&s.answer.startsWith("{"))
      console.log("Inspect",s.id,"· current input validation blocks this saved plan");
  }
  if(invalid.length||drift.length||candidates.length!==byId.size||parsed.candidates.length<50||reviewed.length<15)
    process.exitCode=1;
}
audit().catch(error=>{
  console.error("Audit unavailable. Check local PDF, data files and preview settings.",error?.code??"");
  process.exitCode=1;
});
