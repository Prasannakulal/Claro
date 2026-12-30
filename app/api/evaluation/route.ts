import {problem} from "../../../modules/platform/errors";
import {authorize} from "../../../modules/platform/access";
import {audit,readEvents} from "../../../modules/platform/db";
import {report,reviewGrade} from "../../../modules/evaluation/report";

export async function POST(req:Request){
  try{return await handle(req)}
  catch(error){return problem(error)}
}

async function handle(req:Request){
  const actor=await authorize(req);
  if(!actor)return Response.json({error:"Sign in again."},{status:403});
  const grade=reviewGrade(await req.json().catch(()=>null),report(await readEvents(),0).outputs);
  if(!grade)return Response.json({error:"Choose an existing output and explain the decision in 3–500 characters."},{status:400});
  await audit({step:"grade",at:grade.at,actor,grade});
  return Response.json({grade});
}
