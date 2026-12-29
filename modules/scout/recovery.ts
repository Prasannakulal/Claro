import {districts,keyIssue,mentionsDistrict,type District,type Plan} from "../ai/planner.ts";
import {outage} from "../ai/fallback.ts";

export const example="Find 10 solar installers in Hyderabad";
export function configured(env:Record<string,string|undefined>=process.env){
  return !keyIssue("groq",env.GROQ_API_KEY)||!keyIssue("gemini",env.GEMINI_API_KEY);
}

// Deliberately narrow. Never drop a location, exclusion, or extra filter to force a match.
const districtAliases: [RegExp, District][] = [
  [/^hyderabad$/i, "Hyderabad"],
  [/^(?:medchal(?:[ –-]+malkajgiri)?|malkajgiri)$/i, "Medchal–Malkajgiri"],
  [/^warangal$/i, "Warangal"],
  [/^han(?:u|a)makonda$/i, "Hanumakonda"],
  [/^ranga\s*reddy$/i, "Ranga Reddy"],
  [/^sangareddy$/i, "Sangareddy"],
  [/^karimnagar$/i, "Karimnagar"],
  [/^nizamabad$/i, "Nizamabad"],
  [/^khammam$/i, "Khammam"],
  [/^nalgonda$/i, "Nalgonda"],
  [/^mahab?ubnagar$/i, "Mahabubnagar"],
  [/^siddipet$/i, "Siddipet"],
  [/^suryapet$/i, "Suryapet"],
  [/^pune$/i, "Pune"],
  [/^nagpur$/i, "Nagpur"],
  [/^nashik$/i, "Nashik"],
  [/^thane$/i, "Thane"],
  [/^aurangabad$/i, "Aurangabad"],
  [/^(?:visakhapatnam|vizag)$/i, "Visakhapatnam"],
  [/^vijayawada$/i, "Vijayawada"],
  [/^guntur$/i, "Guntur"],
  [/^tirupati$/i, "Tirupati"],
  [/^kurnool$/i, "Kurnool"],
  [/^kakinada$/i, "Kakinada"],
  [/^(?:ongole|prakasam)$/i, "Ongole"],
  [/^srikakulam$/i, "Srikakulam"],
  [/^bapatla$/i, "Bapatla"],
  [/^nellore$/i, "Nellore"],
  [/^(?:rajahmundry|rajamahendravaram)$/i, "Rajahmundry"],
  [/^anantapur$/i, "Anantapur"],
  [/^kadapa$/i, "Kadapa"],
];

export function directoryPlan(goal:string):Plan|null{
  const text=goal.normalize("NFKC").trim().replace(/\s+/g," ");
  const campaign=/^find (\d{1,2}) reliable solar installers (?:near|in) ([a-z –-]+?) and get them to join us[.!]?$/i.exec(text);
  if(campaign)return directoryPlan("Find "+campaign[1]+" solar installers in "+campaign[2]);
  const match=/^(?:(?:find|show(?: me)?|list|get) )?(?:(\d{1,2}) )?(?:(?:reliable )?solar (?:panel )?installers? (?:in|near|around) )?([a-z][a-z –-]{2,40})[.?!]?$/i.exec(text);
  if(!match)return null;
  const count=Number(match[1]??20);
  if(count<1||count>50)return null;
  const raw=match[2].trim();
  const found=districtAliases.find(([re])=>re.test(raw));
  if(!found)return null;
  return {district:found[1],count};
}

export function goalIssue(goal:string){
  if(!goal.trim()||goal.length>500)return "Enter a search goal of 1–500 characters.";
  if(!districts.some(d=>mentionsDistrict(goal,d)))
    return "Include a supported district in your search (e.g. Hyderabad, Medchal–Malkajgiri, Warangal, Ranga Reddy, Pune).";
  const count=goal.trim().match(/^(?:(?:find|list|show(?: me)?|get)\s+)?([+-]?\d+(?:\.\d+)?)\s+(?:reliable\s+)?(?:solar|installers?)/i);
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
