export class CampaignError extends Error {}
import type {Invite,outcomes} from "../onboarding/testers.ts";
export const segments = ["install","epc"] as const;
export type Segment = typeof segments[number];
export const titles = {install:"Installation teams",epc:"Solar EPC firms"};
export type Member = {id:string;name:string;segment:Segment};
export const fields = ["angle","reason","english","followUp","telugu","followUpTe"] as const;
export type Offer = Record<typeof fields[number],string> & {reward:number};
export type Draft = Record<Segment,Offer>;
export type History={version:number;updated:string;counts:ReturnType<typeof outcomes>;install:number;epc:number};
export type State = {history?:History[];runId?:string;invites?:Invite[];suppressed?:string[];version:number;status:"Draft"|"Approved"|"Rejected";draft:Draft;audience:Member[];source:string;updated:string};
export const starter:Draft = {
  install:{angle:"Practical training for field crews",reason:"Installation teams can use a hands-on session to practice commissioning and fault checks.",reward:500,
    english:"Would a practical workshop on rooftop solar commissioning help your crew? Register your interest in the installer network.",
    followUp:"Still interested in the commissioning workshop? You can review the training plan before deciding.",
    telugu:"మీ బృందానికి సోలార్ ప్యానెళ్ల ఏర్పాటు తర్వాత చేసే పరీక్షలపై శిక్షణ కావాలా? ఇన్‌స్టాలర్ల నెట్‌వర్క్‌లో చేరేందుకు మీ ఆసక్తిని నమోదు చేయండి.",
    followUpTe:"శిక్షణపై ఇంకా ఆసక్తి ఉందా? నిర్ణయం తీసుకునే ముందు శిక్షణ వివరాలు చూడండి."},
  epc:{angle:"A shared project handover process",reason:"EPC firms coordinate multiple teams. A handover kit can help them document inspections and maintenance responsibilities.",reward:800,
    english:"Do you coordinate solar projects across teams? Explore a partner network with a handover kit for inspections and maintenance.",
    followUp:"Would a shared checklist help your next project handover? Review the proposed partner kit.",
    telugu:"మీరు పలు బృందాలతో సౌర విద్యుత్ ప్రాజెక్టులు నిర్వహిస్తున్నారా? తనిఖీలు, నిర్వహణ కోసం ప్రాజెక్టు అప్పగింత కిట్‌ను అందించే భాగస్వాముల నెట్‌వర్క్ వివరాలు చూడండి.",
    followUpTe:"మీ తదుపరి ప్రాజెక్టు అప్పగింతకు తనిఖీ జాబితా ఉపయోగపడుతుందా? ప్రతిపాదిత కిట్ వివరాలు చూడండి."}
};
export function message(s:Segment,offer:Offer,te:boolean,follow:boolean) {
  const body=te?(follow?offer.followUpTe:offer.telugu):(follow?offer.followUp:offer.english);
  const benefit=te?(s==="install"?"శిక్షణ":"ప్రాజెక్టు అప్పగింత కిట్"):(s==="install"?"training":"handover kit");
  return te ? `పరీక్ష కోసం మాత్రమే. ${body}\nప్రతిపాదిత ప్రయోజనం: ₹${offer.reward} విలువైన ${benefit}. ఇది నిజమైన ఆఫర్ కాదు. వైదొలగడానికి ఆహ్వాన పేజీలో “Skip and opt out” ఎంచుకోండి.`
    : `Test only. ${body}\nProposed benefit: ${benefit} worth ₹${offer.reward}. No real reward is offered. Use “Skip and opt out” on the invitation page.`;
}
export function budget(draft:Draft,audience:Member[]) {
  const ids=new Set<string>();
  let total=0;
  for(const s of segments) {
    const amount=draft?.[s]?.reward;
    if(!Number.isSafeInteger(amount)||amount<1||amount>1000) throw new CampaignError("Each benefit must be ₹1–₹1,000 in whole rupees.");
  }
  for(const m of audience) {
    if(!m.id||ids.has(m.id)||!segments.includes(m.segment)) throw new CampaignError("Each recipient must appear once.");
    ids.add(m.id);
    total+=draft[m.segment].reward;
    if(total>50000) throw new CampaignError("Combined budget exceeds ₹50,000.");
  }
  return total;
}
export function validate(raw:Draft,audience:Member[]):Draft {
  budget(raw,audience);
  const draft=structuredClone(starter);
  for(const s of segments){
    draft[s].reward=raw[s].reward;
    for(const f of fields){
      const v=raw[s][f];
      if(typeof v!=="string"||v.trim().length<5||v.length>500)throw new CampaignError("Each text field needs 5–500 characters.");
      if(f==="telugu"||f==="followUpTe"){
        if(!/[\u0C00-\u0C7F]/.test(v))throw new CampaignError("Telugu messages require Telugu script.");
      }else if(!/[a-z]/i.test(v))throw new CampaignError("English text required.");
      if(/[0-9₹$\u0c66-\u0c6f]|https?:|www\.|guaranteed|limited time|claro|act now|హామీ/i.test(v))
        throw new CampaignError("Keep amounts, links, company claims, urgency and guarantees out of the copy.");
      const normalized=v.normalize("NFKC").replace(/[\u200B-\u200D\uFEFF]/g,"").replace(/\s+/g," ");
      if(/\b(income|earnings?|salary|guarantee[ds]?|hurry|last chance|today only|few (?:spots|seats|slots)|limited (?:seats|slots|spots|time)|act now|claro)\b|ఆదాయం|జీతం|హామీ|త్వరపడండి|చివరి అవకాశం|ఈరోజు మాత్రమే|పరిమిత సీట్లు|క్లారో|[0-9₹$]/iu.test(normalized))
        throw new CampaignError("Remove income claims, urgency, amounts and company references in both languages.");
      draft[s][f]=v.trim();
    }
  }
  for(const field of ["angle","reason","english","followUp","telugu","followUpTe"] as const){
    const clean=(s:string)=>s.normalize("NFKC").toLowerCase().replace(/[\p{P}\s]/gu,"");
    if(clean(draft.install[field])===clean(draft.epc[field]))
      throw new CampaignError("Give each group its own angle, explanation and messages.");
  }
  for(const s of segments){
    if(draft[s].english===draft[s].followUp||draft[s].telugu===draft[s].followUpTe)
      throw new CampaignError("Write a separate follow-up for each language.");
  }
  return draft;
}
export function sameAudience(a:Member[],b:Member[]){
  return a.length===b.length&&a.every((m,i)=>m.id===b[i].id&&m.name===b[i].name&&m.segment===b[i].segment);
}
export function sameDraft(a:Draft,b:Draft){
  return segments.every(s=>a[s].reward===b[s].reward&&fields.every(f=>a[s][f]===b[s][f]));
}
export function availableMembers(current:State,rows:Member[],next=true){
  const excluded=new Set(current.suppressed??[]);
  if(next)for(const invite of current.invites??[]){
    if(invite.memberId && (invite.status==="Joined"||invite.status==="Ignored"))excluded.add(invite.memberId);
  }
  return rows.filter(row=>!excluded.has(row.id));
}

export function transition(current:State,action:string,raw:Draft,audience:Member[],source=current.source):State {
  if(!["save","reject","approve","generate"].includes(action))throw new CampaignError("Unknown action");
  if(action!=="reject" && availableMembers(current,audience).length!==audience.length)
    throw new CampaignError("Audience changed. Reload before saving.");
  if(action==="reject")audience=current.audience;
  const draft=action==="reject"?current.draft:validate(raw,audience);
  if(action==="approve"){
    if(!current.version||current.status!=="Draft"||!audience.length)throw new CampaignError("A nonempty draft is required.");
    if(!sameDraft(draft,current.draft)||!sameAudience(current.audience,audience))
      throw new CampaignError("Save changes and review the audience before approval.");
  }
  const priorSuppressed = new Set(current.suppressed ?? []);
  if (action !== "approve") {
    for (const inv of current.invites ?? []) {
      if (inv.memberId && (inv.status === "Ignored" || inv.status === "Joined")) priorSuppressed.add(inv.memberId);
    }
  }
  const suppressed = priorSuppressed.size ? [...priorSuppressed] : undefined;
  return {version:current.version+1,updated:new Date().toISOString(),draft,audience,source,
    ...(suppressed?{suppressed}:{}),
    status:action==="approve"?"Approved":action==="reject"?"Rejected":"Draft"};
}
