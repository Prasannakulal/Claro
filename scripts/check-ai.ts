import {audit} from "../modules/platform/db.ts";
import { models,plan,keyIssue } from "../modules/ai/planner.ts";
import { searchDirectory } from "../modules/ai/scout.ts";
import { review,latestChecks } from "../modules/scout/review.ts";
const [directory,checks] = await Promise.all([review(),latestChecks()]);
for (const provider of ["gemini","groq"] as const) {
  const key = process.env[models[provider].key]?.trim() || "";
  const issue = keyIssue(provider,key);
  if (issue) {console.log(provider,issue);continue;}
  try {
    const {query,metering}=await plan(provider,"Find 10 solar installers in Hyderabad",key);
    await audit({step:"check_ai",model:models[provider].id,at:new Date().toISOString(),metering,query});
    if (!query) throw new Error("Invalid plan");
    const {rows}=searchDirectory(directory.candidates,query,checks);
    console.log(provider,{query,metering,returned:rows.length});
  } catch(error) {
    const e=error as Error & {cause?:{code?:string}};
    console.error(provider,/^(HTTP \d{3}|Invalid plan)$/.test(e.message)?e.message:
      ["ENOTFOUND","EAI_AGAIN","EPERM","ECONNREFUSED"].includes(e.cause?.code||"")?e.cause?.code:"Request failed");
    process.exitCode=1;
  }
}
