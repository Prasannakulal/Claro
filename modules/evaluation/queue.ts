import type {Output} from "./report.ts";
import type {cases} from "./cases.ts";
type Jobs=ReturnType<typeof cases>;
export function pending(primary:Jobs,outputs:Map<string,Output>){
  const saved=[...outputs.values()];
  const seen=new Set(saved.map(o=>JSON.stringify([o.task,o.prompt])));
  const remaining=Math.max(0,25-seen.size);
  return primary.filter(job=>{
    const key=JSON.stringify([job.task,job.prompt]);
    if(seen.has(key)||outputs.has(job.id)||outputs.has(job.id.replace("-groq-","-gemini-")))return false;
    seen.add(key);
    return true;
  }).slice(0,remaining);
}
