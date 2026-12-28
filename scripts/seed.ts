import {readFile} from "node:fs/promises";
import {put,snapshot} from "../modules/platform/db.ts";
import {project} from "../modules/platform/config.ts";
const datasets=["results","research","checks"] as const;
const files=await Promise.all(datasets.map(async name=>{
  const payload=JSON.parse(await readFile("data/"+name+".json","utf8"));
  const rows=name==="results"?payload.candidates:payload;
  if(!Array.isArray(rows)||!rows.length)throw Error("Missing rows for "+name);
  console.log(name,rows.length);
  return {name,payload};
}));
if(process.argv.includes("--apply")){
  console.log("Target",project());
  for(const {name,payload} of files){
    if(await snapshot(name)){
      console.log(name,"already exists, skipped");
      continue;
    }
    await put(name,payload,0);
    console.log(name,"created");
  }
}else console.log("Dry run. No data uploaded.");
