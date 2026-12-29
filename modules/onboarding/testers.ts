import {budget,type State,type Segment} from "../campaign/rules.ts";

import {districts} from "../ai/planner.ts";
export {districts};
export const skills=["Installation","Maintenance","Project coordination"] as const;
export type Invite={token:string;segment:Segment;memberId?:string;status:"Pending"|"Opened"|"Ignored"|"Joined";at?:string;
  signup?:{district:typeof districts[number];skill:typeof skills[number];consentAt:string}};
export function invitations(state:State):Invite[]{
  if(state.status!=="Approved")return [];
  budget(state.draft,state.audience);
  // Demo testers try an offer independently of any particular business.
  const groups=[...new Set(state.audience.map(member=>member.segment))];
  if(!groups.length)return [];
  return Array.from({length:5},(_,i)=>({
    token:crypto.randomUUID(),segment:groups[i%groups.length],status:"Pending" as const
  }));
}
export function findInvite(state:State,token:string){
  if(state.status!=="Approved"||!token)return undefined;
  return state.invites?.find(i=>i.token===token);
}
export function record(state:State,token:string,event:string,district:string,skill:string,consent:boolean){
  const invite=findInvite(state,token);
  if(!invite)throw Error("Inactive invitation");
  if(event==="Withdraw"&&invite.status==="Joined"){
    delete invite.signup;
    invite.status="Ignored";
    invite.at=new Date().toISOString();
    return;
  }
  if(invite.status==="Ignored"||invite.status==="Joined")throw Error("Inactive invitation already answered");
  const at=new Date().toISOString();
  if(event==="Joined"){
    const d=districts.find(x=>x===district),s=skills.find(x=>x===skill);
    if(!d||!s||consent!==true)throw Error("Consent, district and skill required");
    invite.signup={district:d,skill:s,consentAt:at};
  }else if(event!=="Ignored"&&event!=="Opened")throw Error("Invalid event");
  invite.status=event;invite.at=at;
}
export function leaderboard(state:State,district:string){
  if(state.status!=="Approved")return [];
  return (state.invites||[]).flatMap((i,n)=>i.status==="Joined"&&i.signup?.district===district?
    [{alias:"Member "+(n+1),points:10,benefit:i.segment==="install"?"Training preview":"Handover kit preview"}]:[]);
}

export function outcomes(state:State){
  return (["install","epc"] as const).map(segment=>{
    const rows=(state.invites||[]).filter(i=>i.segment===segment);
    return {segment,joined:rows.filter(i=>i.status==="Joined").length,
      openedOnly:rows.filter(i=>i.status==="Opened").length,
      optedOut:rows.filter(i=>i.status==="Ignored").length,
      pending:rows.filter(i=>i.status==="Pending").length};
  });
}

// Only counts and offer values cross the model boundary. Rebuild from known fields.
export function feedback(state:State){
  const history=[...(state.history??[])];
  if(state.status==="Approved")history.push({version:state.version,updated:state.updated,
    counts:outcomes(state),install:state.draft.install.reward,epc:state.draft.epc.reward});
  return history.filter(h=>h.counts.some(c=>c.joined+c.openedOnly+c.optedOut>0)).slice(-3)
    .map(h=>h.counts.map(({segment,joined,openedOnly,optedOut,pending})=>
      ({segment,reward:h[segment],joined,openedOnly,optedOut,pending})));
}
