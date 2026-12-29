import {missingIdentity,sameCompanyName} from "./evidence.ts";
import {usableLocality,type Candidate} from "../scout/tgredco.ts";

export type Research = {
  registration:string; name:string; page:string; pdfPin:string; webPin:string;
  identity:"legal"|"brand"; service:"install"|"epc"|"unclear";
  companySource?:{name:string;url:string};
  findings?:{source:string;detail:string}[]; note:string; urls:string[]; checked:string; manualReview:boolean;
};
type Check = {matchedPin?:string;addressMatch?:"exact"|"partial"|"mismatch"|"unconfirmed";discovery?:string;pages?:import("../scout/research.ts").PageFinding[];name:string; summary:string; source?:string; kind?:string; checked?:string};
export function independent(c:Candidate,link:string){
  const url=URL.parse(link);
  if(!url||url.protocol!=="https:"||url.username||url.password)return false;
  const host=url.hostname.replace(/^www\./,"").replace(/\.$/,"");
  return c.sources.every(source=>{
    const other=URL.parse(source)?.hostname.replace(/^www\./,"").replace(/\.$/,"");
    return other && host!==other && !host.endsWith("."+other) && !other.endsWith("."+host);
  });
}

export function score(c:Candidate, record?:Research, check?:Check) {
  const match=record && record.registration===c.registration && record.name===c.name &&
    c.sources.includes(record.page) && record.urls.length && independent(c,record.urls[0]) && record.urls.every(u=>/^https:\/\//.test(u));
  const review=match ? record : undefined;
  const live=check?.name===c.name && check.kind==="Website" && check.source && independent(c,check.source) ? check : undefined;
  const reasons:{points:number;label:string;detail?:string}[]=[];
  const add=(points:number,label:string,detail?:string)=>reasons.push({points,label,detail});
  const flags:string[]=[];
  if(c.conflict) flags.push("Conflicting names under this registration");
  if(record && !match) flags.push("Saved evidence no longer matches this directory row");
  if(live?.summary===missingIdentity || live?.summary==="Name mismatch or missing") flags.push("Recent site check could not match the name");
  if(live?.addressMatch==="mismatch" || live?.pages?.some(p=>p.signals.includes("PIN differs")))
    flags.push("Website postal code differs from directory. Confirm office location");
  if(review?.manualReview) flags.push("Check the identity or office details in the notes");
  const dirParts=[
    c.registration,
    c.serviceZone?c.serviceZone+" service zone (historical)":c.addressClues?.district||c.locationHint,
    c.directoryPin?`PIN ${c.directoryPin}`:undefined,
    c.addressClues?.plot?`Plot ${c.addressClues.plot}`:undefined,
    c.addressClues?.locality,
    `${c.sources.length} source${c.sources.length===1?"":"s"}`
  ].filter(Boolean);
  add(c.conflict?0:20,"Source listing",c.conflict?"Conflicting registration details":`Verified: ${dirParts.join(" · ")}`);
  const source=review?.companySource;
  const verified=source && review?.urls.includes(source.url) && sameCompanyName(c.name,source.name);
  const identity=source ? (verified?"legal":"brand") : review?.identity || (live?.summary.startsWith("Name match") ? "legal" : undefined);
  const idHost=source?.url ? URL.parse(source.url)?.hostname : live?.source ? URL.parse(live.source)?.hostname : review?.urls[0] ? URL.parse(review.urls[0])?.hostname : undefined;
  const idDetail=identity==="legal"
    ? `Verified: "${c.name}"${idHost?` on ${idHost}`:""}${c.businessDomain?` · domain ${c.businessDomain}`:""}`
    : identity==="brand"
    ? `Partial: Brand name matched${idHost?` on ${idHost}`:""}; legal entity unconfirmed`
    : "Unverified: Company name not yet confirmed on an external site";
  add(identity==="legal"?25:identity==="brand"?10:0,identity==="legal"?"Company name match":identity==="brand"?"Brand match only":"Identity unconfirmed",idDetail);
  const directoryPin=c.directoryPin;
  if(!directoryPin&&review?.pdfPin)flags.push("Directory PIN missing. The entered PIN cannot be confirmed.");
  if(c.directoryPin && review?.pdfPin && c.directoryPin!==review.pdfPin)flags.push("Directory PIN changed. Recheck the address");
  const webPin=review?.webPin||live?.matchedPin;
  const pin=directoryPin && webPin;
  const same=!!pin && directoryPin===webPin;
  // Where the listing has no PIN, require all three independent address clues
  // on a single matching company page. Never infer a PIN from these clues.
  const fullAddress=!directoryPin && !!c.addressClues?.plot && !!c.addressClues.locality && usableLocality(c.addressClues.locality,c.name) &&
    !!c.addressClues.district && !!live?.pages?.some(p=>p.summary.startsWith("Name match") &&
      independent(c,p.source) && p.signals.includes("Locality matches") && p.signals.includes("District matches") &&
      (p.signals.includes("Plot matches")||p.signals.includes("Plot number matches")));
  const locationConfirmed=same||fullAddress;
  if(pin && !same) flags.push("Postal codes differ. Confirm office location");
  const extraAddr=live?.pages?.flatMap(p=>p.signals).filter(s=>["Plot matches","Locality matches","District matches","GSTIN published"].includes(s)) ?? [];
  const addrUnique=[...new Set(extraAddr)];
  const pinDetail=same
    ? `Verified: Directory PIN ${directoryPin} = Website PIN ${webPin}${addrUnique.length?` · ${addrUnique.join(", ")}`:""}`
    : pin
    ? `Mismatch: Directory PIN ${directoryPin} ≠ Website PIN ${webPin}`
    : `Unverified: Directory PIN ${directoryPin||"missing"} · Website PIN ${webPin||"missing"}`;
  if(fullAddress)add(20,"Address match","Matching plot, locality and district on one company page. Directory PIN unavailable.");
  else add(same?20:0,same?"Postal code match":pin?"Postal codes differ":!directoryPin?"Directory PIN missing":"Website PIN missing",pinDetail);
  // Split-page claims require the current directory host and two name matches.
  const sameSitePin=(link:string)=>{
    const url=URL.parse(link);
    if(!same||!url||!c.businessDomain||url.hostname.replace(/^www\./,"")!==c.businessDomain)return false;
    return live?.pages?.some(page=>page.summary.startsWith("Name match") &&
      page.signals.includes("PIN matches") && URL.parse(page.source)?.origin===url.origin);
  };
  const claim=locationConfirmed && live?.pages?.find(p=>p.quote && p.summary.startsWith("Name match") &&
    independent(c,p.source) && ((same && p.signals.includes("PIN matches"))||sameSitePin(p.source)||
      (fullAddress&&p.signals.includes("Locality matches")&&p.signals.includes("District matches")&&
       (p.signals.includes("Plot matches")||p.signals.includes("Plot number matches")))) &&
    (p.signals.includes("Direct installation claim") || p.signals.includes("Direct EPC claim")) &&
    (p.signals.includes("Directory domain")||p.signals.includes("Business domain matches")||live.discovery==="Web search"));
  const direct=claim && (claim.signals.includes("Direct installation claim")?"install":"epc");
  const service=review?.service || (direct || (live?.summary==="Name match · installation mentioned"?"mention":"unclear"));
  const svcDetail=service==="install"
    ? direct&&!review?"Website claims installation on a page matching the name and address. Confirm before approval.":`Verified: Solar installation scope${idHost?` (${idHost})`:""}`
    : service==="epc"
    ? `Verified: Solar EPC scope${idHost?` (${idHost})`:""}`
    : service==="mention"
    ? `Partial: Installation keywords found${idHost?` on ${idHost}`:""}; scope needs review`
    : "Unverified: No confirmed solar installation or EPC evidence";
  add(service==="install"?35:service==="epc"?25:service==="mention"?10:0,
    service==="install"?"Installation described":service==="epc"?"Solar EPC described":service==="mention"?"Installation keyword only":"Installation unconfirmed",svcDetail);
  const raw=reasons.reduce((sum,r)=>sum+r.points,0);
  const total=c.conflict?0:flags.length?Math.min(raw,49):raw;
  if(total<raw) add(total-raw,c.conflict?"Registration conflict":"Review cap");
  const status=flags.length?"Needs review":total>=85 && identity==="legal" && locationConfirmed && service!=="unclear"?"Strong evidence":"Not enough evidence";
  return {total,status,flags,reasons,review,identity,service,same,locationConfirmed,live};
}
export type Assessment = ReturnType<typeof score>;
