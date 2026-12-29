import type {Plan} from "../ai/planner.ts";
import {secondarySources} from "../scout/sources/secondary.ts";

export const limits={rounds:3,records:50,searches:12,concurrency:4,researchMs:60000};
export const day=86400000;
export function fresh(timestamp?:string,days=7,now=Date.now()){
  const age=now-Date.parse(timestamp??"");
  return age>=0 && age<days*day;
}

// Provider output supplies only a validated district and count. All network
// destinations, time budgets and approval rules stay under server control.
export function executionPlan(query:Plan,force:boolean){
  const telangana=["Hyderabad","Medchal–Malkajgiri","Warangal","Hanumakonda","Ranga Reddy","Sangareddy",
    "Karimnagar","Nizamabad","Khammam","Nalgonda","Mahabubnagar","Siddipet","Suryapet"].includes(query.district);
  const maharashtra=["Pune","Nagpur","Nashik","Thane","Aurangabad"].includes(query.district);
  return {query,force,telangana,secondary:maharashtra?secondarySources.msedcl:secondarySources.pmsuryaghar,
    verification:["identity","location","service"],limits};
}
