import { DatabaseSync } from "node:sqlite";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { review } from "../modules/scout/review.ts";
import { targets } from "../modules/scout/website.ts";
import {research} from "../modules/scout/research.ts";
import {latestChecks} from "../modules/scout/review.ts";
import { assess } from "../modules/analyst/evidence.ts";

const mode = process.argv[2];
if (mode !== "--excerpts" && mode !== "--live")
  throw new Error("Select --excerpts or --live after reviewing website terms");
const excerpts = mode === "--excerpts" ? JSON.parse(await readFile("data/site-excerpts.json","utf8")) : {};
const { candidates } = await review();
if (!candidates.length) throw new Error("Import a directory first");
await mkdir("data",{recursive:true});
const db = new DatabaseSync("data/scout.sqlite");
db.exec(`CREATE TABLE IF NOT EXISTS suppliers (
  registration TEXT PRIMARY KEY, name TEXT, location_hint TEXT, sources TEXT);
  CREATE TABLE IF NOT EXISTS checks (
  registration TEXT, checked TEXT, source TEXT, mode TEXT, summary TEXT, elapsed_ms INTEGER);`);
const insert = db.prepare("INSERT INTO suppliers VALUES (?,?,?,?)");
db.exec("BEGIN; DELETE FROM suppliers");
for (const c of candidates) insert.run(c.registration,c.name,c.locationHint,JSON.stringify(c.sources));
db.exec("COMMIT");
const save = db.prepare("INSERT INTO checks VALUES (?,?,?,?,?,?)");
const checks=await latestChecks();
let updated=0;
for (const c of candidates) {
  const source = targets.get(c.registration);
  if (!source || c.conflict || (mode==="--excerpts"&&!excerpts[c.registration])) continue;
  const started = Date.now();
  const checked = new Date().toISOString();
  const result=mode==="--live" ? await research(c) : {
    registration:c.registration,name:c.name,source,kind:"Website excerpt",
    summary:assess(c.name,excerpts[c.registration]).summary,checked
  };
  const summary=result?.summary??"Check failed";
  save.run(c.registration,checked,result?.source??source,result?.kind??"Website",summary,Date.now()-started);
  if(result && (mode==="--live" || checks.get(c.registration)?.kind!=="Website")){
    checks.set(c.registration,result);
    updated++;
  }
  console.log(c.registration,summary);
}
db.close();
await writeFile("data/checks.tmp",JSON.stringify([...checks.values()],null,2));
await rename("data/checks.tmp","data/checks.json");
console.log(candidates.length,"suppliers stored,",updated,"checks updated. AI cost ₹0 (rules only).");
