import {models,keyIssue,type Provider} from "./planner.ts";

const connections=new Set(["ECONNRESET","ETIMEDOUT","EAI_AGAIN","ENOTFOUND","ECONNREFUSED","UND_ERR_SOCKET","UND_ERR_CONNECT_TIMEOUT","UND_ERR_HEADERS_TIMEOUT","UND_ERR_BODY_TIMEOUT"]);
export function outage(error:unknown){
  if(!(error instanceof Error))return;
  if(error.name==="TimeoutError")return "Request timed out";
  if(/^(Provider )?HTTP (401|403|408|429|5\d\d)$/.test(error.message))return error.message;
  const cause=error.cause as {code?:string}|undefined;
  const code=cause?.code??(error as NodeJS.ErrnoException).code;
  if(error.message==="Request timed out"||connections.has(error.message))return error.message;
  if(code&&connections.has(code))return code;
  if(error instanceof TypeError&&error.message==="fetch failed")return "Network failure";
}

// Call only the provider here. Storage, policy checks and approval stay outside the retry boundary.
export async function primaryFirst<T>(call:(provider:Provider,key:string)=>Promise<T>,
  onFallback:(reason:string)=>Promise<void>,env:Record<string,string|undefined>=process.env){
  const key=env.GROQ_API_KEY?.trim()??"";
  let reason=keyIssue("groq",key)?"Groq key missing or invalid":"";
  let original:unknown;
  if(!reason){
    try{
      const result=await call("groq",key);
      return {result,model:models.groq.id,provider:"groq" as const};
    }catch(error){
      const failure=outage(error);
      if(!failure)throw error;
      reason=failure;
      original=error;
    }
  }
  const backup=env.GEMINI_API_KEY?.trim()??"";
  if(keyIssue("gemini",backup))throw original??Error("Groq unavailable and Gemini fallback is not configured.");
  await onFallback(reason);
  const result=await call("gemini",backup);
  return {result,model:models.gemini.id,provider:"gemini" as const};
}
