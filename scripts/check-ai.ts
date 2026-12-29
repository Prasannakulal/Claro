import {audit} from "../modules/platform/db.ts";
import {primaryFirst} from "../modules/ai/fallback.ts";
import {plan} from "../modules/ai/planner.ts";
import {searchDirectory} from "../modules/ai/scout.ts";
import {review,latestChecks} from "../modules/scout/review.ts";

try{
  const [directory,checks]=await Promise.all([review(),latestChecks()]);
  const {provider,model,result:{query,metering}}=await primaryFirst(
    (provider,key)=>plan(provider,"Find 10 solar installers in Hyderabad",key),
    async reason=>{await audit({step:"fallback",provider:"groq",reason,at:new Date().toISOString()})});
  await audit({step:"check_ai",model,at:new Date().toISOString(),metering,query});
  if(!query)throw Error("Invalid plan");
  const {rows}=searchDirectory(directory.candidates,query,checks);
  console.log(provider,{query,metering,returned:rows.length});
}catch(error){
  console.error(error instanceof Error&&/^(HTTP \d{3}|Invalid plan)$/.test(error.message)?error.message:"Check storage access, AI keys and connectivity.");
  process.exitCode=1;
}
