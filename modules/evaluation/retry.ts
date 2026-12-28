import type {EventRow} from "./report.ts";

const temporary=new Set(["Request timed out","ECONNRESET","ETIMEDOUT","EAI_AGAIN","UND_ERR_SOCKET","UND_ERR_CONNECT_TIMEOUT","UND_ERR_HEADERS_TIMEOUT","UND_ERR_BODY_TIMEOUT"]);

// Only emit known labels. Fetch exceptions can include URLs and credentials.
export function failureLabel(error:unknown){
  if(!(error instanceof Error))return "Provider unavailable";
  if(/^(Provider )?HTTP \d{3}$/.test(error.message))return error.message;
  if(error.name==="TimeoutError")return "Request timed out";
  if(error instanceof SyntaxError)return "Invalid provider JSON";
  const cause=error.cause as {code?:unknown}|undefined;
  const code=cause?.code??(error as NodeJS.ErrnoException).code;
  if(typeof code==="string"&&(temporary.has(code)||code==="ENOTFOUND"||code==="ECONNREFUSED"))return code;
  return "Provider unavailable";
}

export function retryAfter(header:string|null,now=Date.now()){
  if(!header?.trim())return;
  const value=header.trim();
  if(/^\d+$/.test(value))return Number(value)*1000;
  const date=Date.parse(value);
  if(Number.isFinite(date))return Math.max(0,date-now);
}

type Job={id:string;execute:()=>Promise<EventRow>};
export const sleep=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
export async function runJob(job:Job,record:(event:EventRow,attempt:number,delay?:number)=>Promise<void>,wait=sleep){
  for(let attempt=1;;attempt++){
    const event=await job.execute();
    const status=event.error?.match(/^(?:Provider )?HTTP (429|502|503|504)$/)?.[1];
    const base=status==="429"?30000:5000;
    const delay=Math.max(base*2**(attempt-1),event.retryAfterMs??0);
    const retry=(!!status||temporary.has(event.error??""))&&attempt<3&&delay<=120000;
    await record(event,attempt,retry?delay:undefined);
    if(!retry)return !event.error;
    await wait(delay);
  }
}
