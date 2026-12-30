// Decode incremental UTF-8, including chunks split inside Telugu characters.
export async function searchResponse(response:Response,update:(text:string)=>void){
  if(!response.body || !response.headers.get("content-type")?.includes("application/x-ndjson"))
    return response.json().catch(()=>null);
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending="";
  while(true){
    const {value,done}=await reader.read();
    if(done)throw Error("Incomplete progress stream");
    const lines=(pending+value).split("\n");
    pending=lines.pop()!;
    for(const line of lines){
      if(!line)continue;
      const event=JSON.parse(line);
      if(event.result)return event.result;
      switch(event.step){
        case "start":update("Planning the search…");break;
        case "cache":update(event.matches+" local matches · "+event.qualified+" qualify for a draft");break;
        case "fetch_directory":update("Downloading and reading the TGREDCO directory…");break;
        case "refresh":update(event.message);break;
        case "fetch_secondary":update("Checking a second public directory…");break;
        case "fetch_map":update("Searching OpenStreetMap for additional suppliers…");break;
        case "research_start":update("Round "+event.round+" · checking "+event.count+" business websites…");break;
        case "website_discovery":update(event.qualified+" suppliers qualify after round "+event.round);break;
        case "claims_start":update("Checking "+event.count+" service quotes against the source pages…");break;
        case "analyst_start":update("Prioritising evidence checks for "+event.count+" unresolved suppliers…");break;
        case "score":update("Ranked "+event.assessed+" records · "+event.verified+" qualify for a draft");break;
      }
    }
  }
}
