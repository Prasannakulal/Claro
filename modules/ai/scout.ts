import type { Candidate } from "../scout/tgredco.ts";
import type { Plan } from "./planner.ts";

// Explicit directory locations take precedence over incidental address text.
export function inDistrict(c:Candidate,district:string){
  const location=c.locationHint==="Check district" ? c.addressClues?.district??c.serviceZone : c.locationHint;
  return !c.conflict && location?.toLowerCase()===district.toLowerCase();
}

export function searchDirectory(candidates:Candidate[], query:Plan, evidence:Map<string,{name:string;summary:string}>, ratings?: Map<string,{total:number}>) {
  const matches = candidates.filter(c=>inDistrict(c,query.district));
  function priority(c:Candidate) {
    const rating=ratings?.get(c.registration);
    if(rating) return rating.total;
    const check = evidence.get(c.registration);
    if (check?.name !== c.name) return 0;
    if (check.summary === "Name match · installation mentioned") return 2;
    return check.summary.startsWith("Name match") ? 1 : 0;
  }
  return {matches:matches.length, rows:matches.sort((a,b)=>priority(b)-priority(a)).slice(0,query.count)};
}
