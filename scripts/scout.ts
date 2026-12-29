import { readFile, mkdir, writeFile, rename } from "node:fs/promises";
import { parseDirectory } from "../modules/scout/tgredco.ts";
import { readPages } from "../modules/scout/pdf.ts";

const file = process.argv[2];
if (!file) throw new Error("Usage: npm run scout -- data/tgredco.pdf");
const pages = await readPages(await readFile(file));
const result = parseDirectory(pages);
console.log({ pages: pages.length, candidates: result.candidates.length,
  duplicates: result.duplicates, issues: result.issues.length });
if (!result.candidates.length) throw new Error("No usable rows. Check text layout or OCR.");
await mkdir("data", {recursive:true});
await writeFile("data/results.tmp", JSON.stringify({...result,refreshedAt:new Date().toISOString()}, null, 2), {mode:0o600});
await rename("data/results.tmp","data/results.json");
