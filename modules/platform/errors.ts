import {failure} from "../scout/recovery.ts";

export class RequestIssue extends Error {
  status:number;
  constructor(status:number,message:string){super(message);this.status=status}
}
export function problem(error:unknown,stage:"storage"|"provider"="storage"){
  const message=error instanceof Error?error.message:"";
  if(error instanceof RequestIssue)return Response.json({error:message},{status:error.status});
  if((error as NodeJS.ErrnoException)?.code==="EEXIST"||/^(Concurrent update|Stale draft|Save changes|Save this shortlist)/.test(message))
    return Response.json({error:"The saved version changed. Reload and check it before continuing."},{status:409});
  if(stage==="provider"){
    const f=failure("planning",error);
    const reason=f.code==="RESPONSE"?"The AI request or response was invalid. Retry or use manual review.":
      f.message.replace("AI search","AI request");
    return Response.json({error:reason,code:f.code},{status:f.status});
  }
  return Response.json({error:"Storage is unavailable. Reload to check the saved version before retrying.",code:"STORAGE"},{status:503});
}

export async function afterCommit(write:()=>Promise<unknown>){
  try{await write()}
  catch{return "Saved successfully, but the audit log is unavailable. Do not submit again."}
}
