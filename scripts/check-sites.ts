import { DatabaseSync } from "node:sqlite";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { review } from "../modules/scout/review.ts";
import { targets, fetchSite } from "../modules/scout/website.ts";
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
const output = [];
for (const c of candidates) {
  const source = targets.get(c.registration);
  if (!source || c.conflict || (mode==="--excerpts"&&!excerpts[c.registration])) continue;
  const started = Date.now();
  let summary: string;
  try {
    const text = mode === "--live" ? await fetchSite(c.registration) : excerpts[c.registration];
    if (!text) throw new Error("No excerpt available");
    summary = assess(c.name,text).summary;
  } catch (error) {
    summary = "Check failed";
    console.error(c.registration, (error as Error).message);
  }
  const checked = new Date().toISOString();
  const kind = mode === "--live" ? "Website" : "Website excerpt";
  save.run(c.registration,checked,source,kind,summary,Date.now()-started);
  output.push({ registration:c.registration, name:c.name, source, kind, summary, checked });
  console.log(c.registration,summary);
}
db.close();
await writeFile("data/checks.tmp",JSON.stringify(output,null,2));
await rename("data/checks.tmp","data/checks.json");
console.log(candidates.length,"suppliers stored,",output.length,"checks. AI cost ₹0 (rules only).");
