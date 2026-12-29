import {validateAddressSignals} from "./discovery.ts";
import {assess} from "../analyst/evidence.ts";
import {fetchSite,sourcesFor} from "./website.ts";
import type {Candidate} from "./tgredco.ts";

export type PageFinding={source:string;summary:string;quote?:string;signals:string[]};
export type Clues={domain?:string;pin?:string;plot?:string};
export const readSite=(id:string,index:number)=>fetchSite(id,fetch,index);

// Compare business clues in memory. Store labels only, never contact details or page text.
export async function research(c:Candidate,read=readSite,clues:Clues={}) {
  const pages:PageFinding[]=[];
  let best:PageFinding|undefined;
  let rank=0;
  for(const [index,source] of sourcesFor(c.registration).entries()){
    let text:string;
    try {text=await read(c.registration,index)}
    catch {
      pages.push({source,summary:"Unavailable or restricted",signals:[]});
      continue;
    }
    const result=assess(c.name,text);
    const signals:string[]=[];
    const lower=text.toLowerCase();
    if(clues.domain && (new URL(source).hostname.replace(/^www\./,"")===clues.domain ||
      [...lower.matchAll(/@([a-z0-9.-]+\.[a-z]{2,})\b/g)].some(m=>m[1]===clues.domain)))
      signals.push("Business domain matches");
    if(clues.pin && [...text.matchAll(/\b[1-9]\d{2}\s?\d{3}\b/g)].some(m=>m[0].replace(/\s/g,"")===clues.pin))
      signals.push("PIN matches");
    if(clues.plot && plotNumber(text)===clues.plot)signals.push("Plot number matches");
    if(/\b(?:founder|director|chairman)\b/i.test(text))signals.push("Leadership details available");
    if(/\bsolar\b/i.test(text) && /\binstallation (?:&|and) commissioning\b/i.test(text))
      signals.push("Check installation and commissioning scope");
    if(result.identity){
      for(const signal of validateAddressSignals(c,text).signals){
        if(!signals.includes(signal) && !(signal==="Plot matches"&&signals.includes("Plot number matches")))signals.push(signal);
      }
    }
    if(result.direct)signals.push("Direct installation claim");
    if(result.epc)signals.push("Direct EPC claim");
    const page={source,summary:result.summary,quote:result.quote,signals};
    pages.push(page);
    // Never combine one entity's identity with another page's installation keywords.
    const weight=result.installationMention?3:result.identity?2:1;
    if(weight>rank){best=page;rank=weight}
  }
  if(!best)return;
  return {registration:c.registration,name:c.name,kind:"Website",source:best.source,
    summary:best.summary,checked:new Date().toISOString(),pages};
}

function plotNumber(text:string){
  return text.match(/\bplot\s*(?:no\.?\s*)?#?\s*(\d+[a-z]?)\b/i)?.[1].toLowerCase();
}

export function businessClues(row:string):Clues {
  const domain=row.match(/@([a-z0-9.-]+\.[a-z]{2,})\b/i)?.[1].toLowerCase();
  const address=row.split(/\b\d{10}\b|\S+@/)[0];
  const pin=address.match(/\b[1-9]\d{2}\s?\d{3}\b/)?.[0].replace(/\s/g,"");
  return {pin,plot:plotNumber(address),domain:domain && !/^(gmail|yahoo|hotmail|outlook|rediffmail)\./.test(domain)?domain:undefined};
}
