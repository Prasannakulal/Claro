const shapes={
  Scout:"M10 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15Zm5.4-2.6L21 21",
  Analyst:"M4 4v16h17M9 15v-4m5 4V5m5 10V9",
  Campaign:"M3 9v6h5l12 5V4L8 9H3Zm5 0v6m-3 0 2 6h3l-2-6",
  Evaluation:"M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM8 14l3 3 5-6",
  Arrow:"M4 12h16m-6-6 6 6-6 6",
  External:"M6 18 18 6M7 6h11v11",
  Spark:"M9 4c1 7 2 8 8 9-6 1-7 2-8 9-1-7-2-8-8-9 6-1 7-2 8-9ZM18 2v6m-3-3h6",
  Pin:"M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  File:"M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h4",
  Next:"m9 6 6 6-6 6",
  Filter:"M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zm6 10h4v4h-4z",
  Check:"m4 12 5 5L20 6"
};
export function Icon({name,size=17}:{name:keyof typeof shapes;size?:number}){
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={shapes[name]}/></svg>;
}
export function Brand(){
  return <div className="brand"><svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">
    {Array.from({length:16},(_,i)=><path key={i} transform={"rotate("+i*22.5+" 18 18)"} d="M18 2v7" stroke="var(--red)" strokeWidth="3.1" strokeLinecap="round"/>)}
  </svg>Claro</div>
}
export function Badge({label}:{label:string}){
  return <span className={"badge "+(["Strong evidence","Approved","Correct"].includes(label)?"good":["Needs review","Incorrect","Conflict","Rejected"].includes(label)?"warn":"")}>{label}</span>
}
