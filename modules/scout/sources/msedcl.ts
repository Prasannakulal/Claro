import {createHash} from "node:crypto";
import {publicGet} from "../public-page.ts";
import {checkPolicy} from "../website.ts";
import type {Candidate,Page} from "../tgredco.ts";
import {directoryDomain} from "../domains.ts";
import {normalizeCompanyKey} from "../merge.ts";

export const agencyPDF="https://css.mahadiscom.in/ui/rooftop/Images/Details_of_Agencies.pdf";
// The first four pages list service zones. The remaining pages list contacts.
// A zone assignment is not a physical address or proof of current approval.
const zones=/^(Akola|Amravati|Aurangabad|Baramati|Bhandup\s*\(U\)|Chandrapur|Gondiya|Jalgaon|Kalyan|Kokan Zone Ratnagiri|Kolhapur|Latur|Nagpur|Nanded|Nashik|Pune)(?:\s+|$)/i;
export function parseAgencies(pages:Page[],district:string){
  const rows=new Map<string,Candidate>();
  const contacts=pages.filter(p=>p.page>4).map(p=>p.text).join("\n")
    .split(/(?:^|\n)\s*\d{1,3}\s+/).map(row=>row.replace(/\s+/g," ").trim());
  for(const {page,text} of pages){
    if(page>4)continue;
    let active=false;
    for(const raw of text.split(/\r?\n/)){
      const line=raw.replace(/\s+/g," ").trim();
      const match=line.match(zones);
      if(match)active=match[1].toLowerCase()===district.toLowerCase();
      if(!active)continue;
      const name=line.slice(match?.[0].length??0).trim();
      if(!/^[a-z][a-z .&'()/-]{2,119}$/i.test(name)||/empanel|name of zone|scheme|MSEDCL/i.test(name))continue;
      const key=normalizeCompanyKey(name);
      if(!key||rows.has(key))continue;
      const contact=contacts.find(row=>normalizeCompanyKey(row.split(/\s+\S+@/)[0])===key);
      const businessDomain=contact?directoryDomain(contact):undefined;
      const id=createHash("sha256").update(district+"|"+key).digest("hex").slice(0,20);
      rows.set(key,{registration:"MSEDCL-"+id,name,serviceZone:district,locationHint:"Check district",
        ...(businessDomain?{businessDomain}:{}),sources:[agencyPDF+"#page="+page],status:"Needs review"});
    }
  }
  return [...rows.values()];
}

export async function fetchAgencies(district:string,get=publicGet){
  const source=agencyPDF;
  const signal=AbortSignal.timeout(15000);
  try{
    await checkPolicy(await get(new URL("/robots.txt",source).href,signal));
    await new Promise(resolve=>setTimeout(resolve,2000));
    const res=await get(source,signal);
    if(!res.ok)throw Error();
    const {readPages}=await import("../pdf.ts");
    const candidates=parseAgencies(await readPages(new Uint8Array(await res.arrayBuffer())),district);
    return {candidates,step:{source,message:candidates.length+
      " historical MSEDCL agencies for the "+district+" zone. Check current service and location."}};
  }catch{
    return {candidates:[] as Candidate[],step:{source,message:"MSEDCL agency PDF unavailable or restricted. Continuing with other sources."}};
  }
}
