export type Output={id:string;task:string;prompt:string;rubric:string;answer:string;model:string;elapsedMs:number;at:string};
export type Grade={id:string;correct:boolean;note:string;at:string};
export type EventRow={step:string;retryAfterMs?:number;model?:string;usage?:unknown;metering?:unknown;error?:string;sample?:Output;grade?:Grade;elapsedMs?:number};
type Usage={calls:number;unknown:number;input:number;output:number;usd:number};
function empty():Usage{return {calls:0,unknown:0,input:0,output:0,usd:0}}
function add(total:Usage,value:unknown){
  total.calls++;
  const data=value as Record<string,number>|null;
  const input=data?.input??data?.prompt,output=data?.output??data?.completion,usd=data?.estimatedUSD;
  if(input===undefined||output===undefined||usd===undefined||!Number.isSafeInteger(input)||!Number.isSafeInteger(output)||
      input<0||output<0||!Number.isFinite(usd)||usd<0){total.unknown++;return}
  total.input+=input;total.output+=output;total.usd+=usd;
}

export function reviewGrade(raw:Partial<Grade>|null,outputs:Map<string,Output>):Grade|undefined{
  if(typeof raw?.id!=="string"||!outputs.has(raw.id)||typeof raw.correct!=="boolean"||
    typeof raw.note!=="string"||raw.note.trim().length<3||raw.note.length>500)return;
  return {id:raw.id,correct:raw.correct,note:raw.note.trim(),at:new Date().toISOString()};
}

export function report(events:EventRow[],strongCount:number){
  const models=new Map<string,Usage>(),outputs=new Map<string,Output>(),grades=new Map<string,Grade>();
  const total=empty(),operations=empty();
  let failures=0;
  for(const event of events){
    if(event.step==="evaluation"&&event.sample)outputs.set(event.sample.id,event.sample);
    if(event.step==="grade"&&event.grade&&outputs.has(event.grade.id))grades.set(event.grade.id,event.grade);
    if(event.error||event.step==="failed")failures++;
    if(!event.model||!("usage" in event||"metering" in event))continue;
    const usage=event.usage??event.metering;
    const row=models.get(event.model)??empty();
    add(row,usage);add(total,usage);
    if(event.step!=="evaluation"&&event.step!=="check_ai")add(operations,usage);
    models.set(event.model,row);
  }
  const correct=[...grades.values()].filter(g=>g.correct).length;
  return {total,operations,models,outputs,grades,correct,failures,
    accuracy:grades.size?correct/grades.size:null,
    perLead:strongCount>0&&operations.calls>operations.unknown?operations.usd/strongCount:null};
}
