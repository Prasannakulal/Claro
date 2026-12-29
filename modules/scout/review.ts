import {relevantMapName} from "./sources/map-filter.ts";
import {readData,remote} from "../platform/db.ts";
import { readFile } from "node:fs/promises";
import { directory,parserVersion,parseDirectory,usableLocality } from "./tgredco.ts";

export type Catalog=Omit<ReturnType<typeof parseDirectory>,"parserVersion"> & {parserVersion?:number} & {label:string;refreshedAt?:string};
// Reparse a legacy local import in memory only when all registration IDs,
// source pages and PINs agree. Never mark a replay as a fresh download.
export function sameSnapshot(saved:Catalog,parsed:ReturnType<typeof parseDirectory>){
  const index=new Map(parsed.candidates.map(c=>[c.registration,c]));
  return index.size>0 && saved.candidates.length===index.size &&
    new Set(saved.candidates.map(c=>c.registration)).size===index.size &&
    saved.candidates.every(c=>{
      const row=index.get(c.registration);
      return row && c.conflict===row.conflict && c.directoryPin===row.directoryPin &&
        c.businessDomain===row.businessDomain && c.sources.length===row.sources.length &&
        row.sources.every(url=>c.sources.includes(url));
    });
}
let cached:{path:string;modified:number;parsed:Promise<ReturnType<typeof parseDirectory>>}|undefined;
async function localReplay(saved:Catalog){
  if(remote()||saved.parserVersion===parserVersion||!saved.candidates.some(c=>c.sources.some(url=>url.startsWith(directory))))return;
  try{
    const {stat}=await import("node:fs/promises");
    const path=process.cwd()+"/data/tgredco.pdf";
    const modified=(await stat(path)).mtimeMs;
    if(!cached||cached.path!==path||cached.modified!==modified){
      const {readPages}=await import("./pdf.ts");
      cached={path,modified,parsed:readFile(path).then(readPages).then(pages=>parseDirectory(pages))};
    }
    const parsed=await cached.parsed;
    if(sameSnapshot(saved,parsed))return {...saved,...structuredClone(parsed)};
  }catch{cached=undefined}
}
export async function review():Promise<Catalog> {
  try {
    const result: ReturnType<typeof parseDirectory> & {label?:string} = JSON.parse(await readData("results"));
    const primary=result.candidates.filter(c=>c.sources.some(url=>url.startsWith(directory)));
    const replay=await localReplay({...result,candidates:primary,label:result.label??"Local PDF import"});
    if(replay){
      const other=result.candidates.filter(c=>!c.sources.some(url=>url.startsWith(directory)));
      result.candidates=[...replay.candidates,...other];
      result.parserVersion=replay.parserVersion;
    }
    result.candidates=result.candidates.filter(c=>!c.registration.startsWith("OSM-")||
      c.sources.some(url=>!url.startsWith("https://www.openstreetmap.org/"))||relevantMapName(c.name));
    // Old imports sometimes included the M/s. business prefix in the locality.
    for(const c of result.candidates){
      if(c.addressClues?.locality && !usableLocality(c.addressClues.locality,c.name))
        delete c.addressClues.locality;
    }
    return { ...result, label:result.label ?? (remote()?"Saved PDF import":"Local PDF import") };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  if(remote())return {...parseDirectory([]),label:"Awaiting private import"};
  try {
    const pages = JSON.parse(await readFile("data/excerpt.json","utf8"));
    try {
      pages.push(...JSON.parse(await readFile("data/more.json", "utf8")));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    return { ...parseDirectory(pages), label:"Directory excerpts · " + pages.length + " pages" };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return { ...parseDirectory([]), label:"Awaiting PDF import" };
  }
}

export type Check = {retryAt?:string;matchedPin?:string;discovery?:string;pages?:import("./research.ts").PageFinding[];registration:string; name:string; source:string; kind:string; summary:string; checked:string};
export async function latestChecks() {
  try {
    const checks: Check[] = JSON.parse(await readData("checks"));
    return new Map(checks.map(c=>[c.registration,c]));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return new Map<string, Check>();
  }
}
