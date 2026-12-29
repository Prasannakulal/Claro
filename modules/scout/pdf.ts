import {createRequire} from "node:module";
import {dirname,join,sep} from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { Page } from "./tgredco.ts";

export async function readPages(bytes: Uint8Array): Promise<Page[]> {
  if (bytes.length > 25_000_000 || Buffer.from(bytes.slice(0,5)).toString() !== "%PDF-")
    throw new Error("Expected a PDF up to 25 MB");
  const root=dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"));
  const task = getDocument({standardFontDataUrl:join(root,"standard_fonts")+sep,data: new Uint8Array(bytes), isEvalSupported:false});
  try {
    const pdf = await task.promise;
    const pages: Page[] = [];
    for (let page = 1; page <= pdf.numPages; page++) {
      const sheet = await pdf.getPage(page);
      const {items} = await sheet.getTextContent();
      const text = items.map(item => "str" in item ? item.str + (item.hasEOL ? "\n" : "") : "").join("");
      pages.push({page, text});
      sheet.cleanup();
    }
    return pages;
  } finally {
    await task.destroy();
  }
}
