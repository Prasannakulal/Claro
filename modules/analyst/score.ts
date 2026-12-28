import type {Candidate} from "../scout/tgredco.ts";

export type Research = {
  registration:string; name:string; page:string; pdfPin:string; webPin:string;
  identity:"legal"|"brand"; service:"install"|"epc"|"unclear";
  note:string; urls:string[]; checked:string; manualReview:boolean;
};
type Check = {name:string; summary:string; source?:string; kind?:string; checked?:string};
export function score(c:Candidate, record?:Research, check?:Check) {
  const match=record && record.registration===c.registration && record.name===c.name &&
    c.sources.includes(record.page) && record.urls.length && record.urls.every(u=>/^https:\/\//.test(u));
  const review=match ? record : undefined;
  const live=check?.name===c.name && check.kind==="Website" && check.source?.startsWith("https://") ? check : undefined;
  const reasons:{points:number;label:string}[]=[];
  const add=(points:number,label:string)=>reasons.push({points,label});
  const flags:string[]=[];
  if(c.conflict) flags.push("Conflicting names under this registration");
  if(record && !match) flags.push("Saved evidence no longer matches this directory row");
  if(live?.summary==="Name mismatch or missing") flags.push("Recent site check could not match the name");
  if(review?.manualReview) flags.push("Check the identity or office details in the notes");
  add(c.conflict?0:20,"Directory registration");
  const identity=review?.identity || (live?.summary.startsWith("Name match") ? "legal" : undefined);
  add(identity==="legal"?25:identity==="brand"?10:0,identity==="legal"?"Company name match":identity==="brand"?"Brand match only":"Identity unconfirmed");
  const pin=review?.pdfPin && review.webPin;
  const same=!!pin && review?.pdfPin===review?.webPin;
  if(pin && !same) flags.push("Postal codes differ. Confirm office location");
  add(same?20:0,same?"Postal code match":"No matching postal codes");
  const service=review?.service || (live?.summary==="Name match · installation mentioned"?"mention":"unclear");
  add(service==="install"?35:service==="epc"?25:service==="mention"?10:0,
    service==="install"?"Installation described":service==="epc"?"Solar EPC described":service==="mention"?"Installation keyword only":"Installation unconfirmed");
  const raw=reasons.reduce((sum,r)=>sum+r.points,0);
  const total=c.conflict?0:flags.length?Math.min(raw,49):raw;
  if(total<raw) add(total-raw,c.conflict?"Registration conflict":"Review cap");
  const status=flags.length?"Needs review":total>=85 && same && service!=="unclear"?"Strong evidence":"Not enough evidence";
  return {total,status,flags,reasons,review,identity,service,same,live};
}
export type Assessment = ReturnType<typeof score>;
