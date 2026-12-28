import {readFile} from "node:fs/promises";
import {score,type Research} from "./score.ts";
import type {Candidate} from "../scout/tgredco.ts";
import type {latestChecks} from "../scout/review.ts";

export async function assessments(rows:Candidate[], checks:Awaited<ReturnType<typeof latestChecks>>) {
  let notes:Research[]=[];
  try {notes=JSON.parse(await readFile("data/research.json","utf8"))}
  catch(error){if((error as NodeJS.ErrnoException).code!=="ENOENT") throw error}
  const records=new Map(notes.map(n=>[n.registration,n]));
  return new Map(rows.map(c=>[c.registration, score(c,records.get(c.registration),checks.get(c.registration))]));
}
