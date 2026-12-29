import {budget,type State,type Segment} from "../campaign/rules.ts";

export const districts=["Hyderabad","Medchal–Malkajgiri"] as const;
export const skills=["Installation","Maintenance","Project coordination"] as const;
export type Invite={token:string;segment:Segment;memberId?:string;status:"Pending"|"Opened"|"Ignored"|"Joined";at?:string;
  signup?:{district:typeof districts[number];skill:typeof skills[number];consentAt:string}};
export function invitations(state:State):Invite[]{
  if(state.status!=="Approved")return [];
  budget(state.draft,state.audience);
  const seats=state.audience.slice(0,5);
  const other=state.audience.find(m=>m.segment!==seats[0]?.segment);
  if(other&&!seats.includes(other))seats[seats.length-1]=other;
  return seats.map(m=>({token:crypto.randomUUID(),segment:m.segment,memberId:m.id,status:"Pending"}));
}
export function findInvite(state:State,token:string){
  if(state.status!=="Approved"||!token)return undefined;
  return state.invites?.find(i=>i.token===token);
}
export function record(state:State,token:string,event:string,district:string,skill:string,consent:boolean){
  const invite=findInvite(state,token);
  if(!invite||invite.status==="Ignored"||invite.status==="Joined")throw Error("Inactive invitation");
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
