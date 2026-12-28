import { readFile } from "node:fs/promises";
import { parseDirectory } from "./tgredco.ts";

export async function review() {
  try {
    const result: ReturnType<typeof parseDirectory> & {label?:string} = JSON.parse(await readFile("data/results.json","utf8"));
    return { ...result, label:result.label ?? "Local PDF import" };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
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

type Check = {registration:string; name:string; source:string; kind:string; summary:string; checked:string};
export async function latestChecks() {
  try {
    const checks: Check[] = JSON.parse(await readFile("data/checks.json","utf8"));
    return new Map(checks.map(c=>[c.registration,c]));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return new Map<string, Check>();
  }
}
