import {project} from "../modules/platform/config.ts";
import {snapshot} from "../modules/platform/db.ts";

async function check(){
  const key=process.env.SUPABASE_PUBLISHABLE_KEY;
  if(!key||!process.env.SUPABASE_SECRET_KEY)throw Error("Fill in the publishable and secret keys in .env.hosted first.");
  console.log("Checking",project());
  const headers={apikey:key};
  const settings=await fetch(project()+"/auth/v1/settings",{headers,redirect:"error",signal:AbortSignal.timeout(10000)});
  if(!settings.ok)throw Error("Auth settings HTTP "+settings.status);
  const config=await settings.json();
  console.log("Email login:",config.external?.email,"Public signup disabled:",config.disable_signup);
  for(const name of ["results","research","checks"] as const){
    const row=await snapshot<unknown[]|{candidates:unknown[]}>(name);
    if(!row)throw Error("Missing "+name);
    const items=Array.isArray(row.payload)?row.payload:row.payload.candidates;
    console.log(name,items.length);
  }
  console.log("Reviewer IDs configured:",!!process.env.REVIEWER_IDS?.trim());
}
check().catch(e=>{console.error(e.cause?.code||e.message);process.exitCode=1});
