import {keyIssue,mentionsDistrict,type Plan} from "../ai/planner.ts";
import {outage} from "../ai/fallback.ts";

export const example="Find 10 solar installers in Hyderabad";
export function configured(env:Record<string,string|undefined>=process.env){
  return !keyIssue("groq",env.GROQ_API_KEY)||!keyIssue("gemini",env.GEMINI_API_KEY);
}

// Deliberately narrow. Never drop a location, exclusion, or extra filter to force a match.
export function directoryPlan(goal:string):Plan|null{
  const text=goal.normalize("NFKC").trim().replace(/\s+/g," ");
  const match=/^(?:(?:find|show(?: me)?|list|get) )?(?:(\d{1,2}) )?(?:solar (?:panel )?installers? (?:in|near|around) )?(hyderabad|medchal(?:[ –-]+malkajgiri)?|malkajgiri)[.?!]?$/i.exec(text);
  if(!match)return null;
  const count=Number(match[1]??20);
  if(count<1||count>50)return null;
  return {district:match[2].toLowerCase()==="hyderabad"?"Hyderabad":"Medchal–Malkajgiri",count};
}

export function goalIssue(goal:string){
  if(!goal.trim()||goal.length>500)return "Enter a search goal of 1–500 characters.";
  if(!mentionsDistrict(goal,"Hyderabad")&&!mentionsDistrict(goal,"Medchal–Malkajgiri"))
    return "Include a supported district in your search. Choose Hyderabad or Medchal–Malkajgiri.";
  const count=goal.trim().match(/^(?:(?:find|list|show(?: me)?|get)\s+)?([+-]?\d+(?:\.\d+)?)\s+(?:solar|installers?)/i);
  if(count&&(!Number.isInteger(Number(count[1]))||Number(count[1])<1||Number(count[1])>50))
    return "Request between 1 and 50 installers in one search.";
}

export type Stage="session"|"planning"|"directory"|"save";
export function failure(stage:Stage,error:unknown){
  if(stage==="session")return {status:503,code:"SESSION",message:"We couldn’t verify your session. Refresh the page and try again."};
  if(stage==="save")return {status:503,code:"SAVE",message:"We couldn’t save this search. Try again before opening a shortlist."};
  if(stage==="directory")return {status:503,code:"DIRECTORY",message:"Supplier records are unavailable. Retry in a moment or ask the reviewer to check the directory import."};
  const reason=outage(error);
  if(!reason)return {status:502,code:"RESPONSE",message:"Scout couldn’t read the AI response. Try again or simplify your goal."};
  if(/429$/.test(reason))return {status:429,code:"RATE_LIMIT",message:"AI requests are temporarily limited. Wait a minute before retrying."};
  if(/timed out|TIMEOUT|408$|ETIMEDOUT/i.test(reason))return {status:504,code:"TIMEOUT",message:"The AI search took too long. Try again in a moment."};
  if(/401$|403$/.test(reason))return {status:503,code:"CREDENTIALS",message:"AI access was denied. Ask the administrator to check the provider credentials."};
  return {status:503,code:"UNAVAILABLE",message:"The AI service is unavailable. Try again in a moment."};
}
