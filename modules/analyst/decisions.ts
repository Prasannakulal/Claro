import {score,type Research} from "./score.ts";
import type {Candidate} from "../scout/tgredco.ts";

export type Decision={
  action:"Approved"|"Rejected"|"Needs more research";
  actor:string; at:string; source:string; note:string; name:string; page:string;
  evidence?:Research;
};
export type Entry={registration:string;history?:Decision[]} & (Research|{name?:undefined});
type Check=Parameters<typeof score>[2];
export class ReviewError extends Error {}

export function evaluate(c:Candidate,entry?:Entry,check?:Check){
  const history=entry?.history??[];
  const last=history.at(-1);
  const valid=last?.name===c.name && c.sources.includes(last.page);
  const original=entry?.name ? entry : undefined;
  const result=score(c,last?.evidence??original,check);
  const approved=valid && last?.action==="Approved" && result.status==="Strong evidence";
  const decision=last?(!valid || (last.action==="Approved"&&!approved)?"Review again":last.action):"Pending";
  return {...result,history,decision,approved};
}

export function decide(c:Candidate,entry:Entry|undefined,check:Check,input:Record<string,unknown>,actor:string):Entry {
  const {action,version,service}=input;
  if(input.name!==c.name || input.page!==c.sources[0] || version!==(entry?.history?.length??0))
    throw new ReviewError("The supplier or review changed. Reload before saving.");
  if(action!=="Approved" && action!=="Rejected" && action!=="Needs more research")
    throw new ReviewError("Choose a review decision.");
  const note=typeof input.note==="string"?input.note.trim():"";
  if(note.length<5||note.length>1000)throw new ReviewError("Enter 5–1,000 characters explaining the decision.");
  const url=typeof input.source==="string"?URL.parse(input.source):null;
  if(!url||url.protocol!=="https:"||url.username||url.password||url.href.length>2048)
    throw new ReviewError("Provide an HTTPS evidence link without credentials.");
  const at=new Date().toISOString();
  const decision:Decision={action,actor,at,source:url.href,note,name:c.name,page:c.sources[0]};
  if(action==="Approved"){
    if(c.conflict || input.confirmed!==true || (service!=="epc"&&service!=="install"))
      throw new ReviewError("Confirm the registered company and service. Conflicting registrations cannot be approved.");
    const {pdfPin,webPin}=input;
    if(typeof pdfPin!=="string"||! /^[1-9]\d{5}$/.test(pdfPin)||pdfPin!==webPin)
      throw new ReviewError("Verify both six-digit PINs. If they differ, choose Needs more research.");
    const original=entry?.name===c.name && c.sources.includes(entry.page)?entry:undefined;
    if((c.directoryPin && c.directoryPin!==pdfPin)||(original?.pdfPin && original.pdfPin!==pdfPin))
      throw new ReviewError("The PIN differs from the saved directory. Check the directory entry first.");
    const evidence:Research={registration:c.registration,name:c.name,page:c.sources[0],pdfPin,webPin,
      identity:"legal",service,note,checked:at.slice(0,10),manualReview:false,
      urls:[...new Set([url.href,...(original?.urls??[])])],findings:original?.findings};
    if(score(c,evidence,check).status!=="Strong evidence")
      throw new ReviewError("Resolve the outstanding evidence flags before approving.");
    decision.evidence=evidence;
  }
  return {...(entry??{registration:c.registration}),history:[...(entry?.history??[]),decision]};
}
