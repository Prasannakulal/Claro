import { readFile } from "node:fs/promises";
import { parseDirectory } from "./tgredco.ts";

export async function review() {
  try {
    const result: ReturnType<typeof parseDirectory> = JSON.parse(await readFile("data/results.json","utf8"));
    return { ...result, label:"Local PDF import" };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  try {
    const pages = JSON.parse(await readFile("data/excerpt.json","utf8"));
    return { ...parseDirectory(pages), label:"Source excerpt · pages 1–2" };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return { ...parseDirectory([]), label:"Awaiting PDF import" };
  }
}
