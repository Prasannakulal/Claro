import {agencyPDF} from "./msedcl.ts";
import {createHash} from "node:crypto";
import { parse, type DefaultTreeAdapterMap } from "parse5";
import { businessHost, directoryDomain } from "../domains.ts";
import { publicGet } from "../public-page.ts";
import { checkPolicy } from "../website.ts";
import type { Candidate, Page } from "../tgredco.ts";

export const secondarySources = {
  pmsuryaghar: "https://pmsuryaghar.gov.in/",
  msedcl: agencyPDF,
} as const;

function textContent(node: DefaultTreeAdapterMap["node"]): string {
  if ("value" in node && node.nodeName === "#text") return node.value;
  if ("childNodes" in node) return node.childNodes.map(textContent).join(" ");
  return "";
}

function findWebsiteInRow(node: DefaultTreeAdapterMap["node"], rawText: string): string | undefined {
  if ("tagName" in node && node.tagName === "a") {
    const href = node.attrs.find(a => a.name === "href")?.value ?? "";
    const parsed = URL.parse(href);
    if (parsed && (parsed.protocol === "https:" || parsed.protocol === "http:")) {
      const host = businessHost(parsed.hostname);
      if (host) return host;
    }
  }
  if ("childNodes" in node) {
    for (const child of node.childNodes) {
      const found = findWebsiteInRow(child, rawText);
      if (found) return found;
    }
  }
  return directoryDomain(rawText);
}

/**
 * Parse a public HTML vendor table into privacy-safe Candidate records.
 * Strips phone numbers and personal email addresses.
 */
export function parseVendorTable(html: string, sourceUrl: string, prefix = "WEB"): Candidate[] {
  const doc = parse(html);
  const rows: DefaultTreeAdapterMap["element"][] = [];
  function walk(node: DefaultTreeAdapterMap["node"]) {
    if ("tagName" in node && node.tagName === "tr") rows.push(node);
    if ("childNodes" in node) node.childNodes.forEach(walk);
  }
  walk(doc);

  const candidates: Candidate[] = [];

  for (const tr of rows) {
    const cells = tr.childNodes.filter(
      (n): n is DefaultTreeAdapterMap["element"] => "tagName" in n && (n.tagName === "td")
    );
    if (cells.length < 2) continue;
    const cellTexts = cells.map(c => textContent(c).replace(/\s+/g, " ").trim());
    const joined = cellTexts.join(" | ");
    if (!/[a-z]{3}/i.test(joined) || /^(?:sr\.?\s*no|sl\.?\s*no|company|vendor)/i.test(cellTexts[0])) continue;

    // Pick first text-heavy cell that looks like a business name (skip pure numbers/serials)
    const nameCell = cellTexts.find(t => /[a-z]{3}/i.test(t) && !/^[A-Z]{2,6}\d{4,}$/i.test(t) && !/@/.test(t));
    if (!nameCell) continue;
    const name = nameCell.replace(/^m\s*\/\s*s\.?\s*/i, "").split(/\s{2,}|\|/)[0].trim();
    if (name.length < 3 || /\d{8}|https?:/i.test(name)) continue;

    const pinMatch = joined.match(/\b([1-9]\d{2}[ \t]?\d{3})\b/);
    const directoryPin = pinMatch ? pinMatch[1].replace(/\s/g, "") : undefined;
    const businessDomain = findWebsiteInRow(tr, joined);

    const districtMatch = joined.match(/\b(Hyderabad|Medchal[–-]?Malkajgiri|Secunderabad|Warangal|Hanumakonda|Ranga\s*Reddy|Sangareddy|Karimnagar|Nizamabad|Khammam|Pune|Nagpur|Nashik|Thane|Mumbai|Visakhapatnam|Vijayawada|Guntur|Indore|Bhopal)\b/i);
    const district = districtMatch?.[1]?.replace(/\s+/g, " ");
    const locationHint =
      district && /medchal/i.test(district) ? "Medchal–Malkajgiri" :
      district && /hyderabad/i.test(district) ? "Hyderabad" :
      district && /secunderabad/i.test(district) ? "Secunderabad" : "Check district";


    if(!district && !directoryPin && !businessDomain)continue;
    if(!/\b(solar|photovoltaic|epc|energy|renewables?|technologies|pvt|private|ltd|limited|llp|enterprises|engineering)\b/i.test(name) && !businessDomain)continue;
    // Synthetic identifiers must remain stable when a table is re-ordered.
    const key=createHash("sha256").update(JSON.stringify([sourceUrl,name,directoryPin,district])).digest("hex").slice(0,20);
    const idToken = cellTexts.find(t => /^[A-Z]{2,6}\d{4,}$/i.test(t))?.toUpperCase() ?? `${prefix}-${key}`;
    candidates.push({
      registration: idToken,
      name,
      locationHint,
      ...(directoryPin ? { directoryPin } : {}),
      ...(businessDomain ? { businessDomain } : {}),
      ...(district ? { addressClues: { district } } : {}),
      sources: [sourceUrl],
      status: "Needs review",
    });
  }
  return candidates;
}

/**
 * Parse a generic messy vendor PDF (numbered or line-delimited rows) as a second source.
 */
export function parseGenericVendorPdf(pages: Page[], sourceUrl: string, prefix = "PDF2"): Candidate[] {
  const candidates: Candidate[] = [];
  let seq = 0;
  for (const { page, text } of pages) {
    if (!text.trim()) continue;
    const blocks = text.replace(/\r/g, "").split(/\n(?=\d{1,4}[\s.)]+[A-Z])/);
    for (const block of blocks) {
      const cleaned = block.replace(/^\d{1,4}[\s.)]+/, "").trim();
      if (cleaned.length < 6) continue;
      const lines = cleaned.split(/\n+/).map(l => l.trim()).filter(Boolean);
      const name = lines[0]?.replace(/^m\s*\/\s*s\.?\s*/i, "").split(",")[0].trim();
      if (!name || name.length < 3 || !/[a-z]{3}/i.test(name) || /\S+@\S+|\d{8}|https?:/i.test(name)) continue;
      const safeRow = cleaned.replace(/\b\d{10}\b/g, " ").replace(/\S+@\S+/g, " ");
      const pinMatch = safeRow.match(/\b([1-9]\d{2}[ \t]?\d{3})\b/);
      const businessDomain = directoryDomain(cleaned);
      const districtMatch = safeRow.match(/\b(Hyderabad|Medchal[–-]?Malkajgiri|Warangal|Hanumakonda|Ranga\s*Reddy|Sangareddy|Pune|Nagpur|Goa|North Goa|South Goa)\b/i);
      const district = districtMatch?.[1];
      seq++;
      candidates.push({
        registration: `${prefix}-${page}-${seq}`,
        name,
        locationHint: district && /hyderabad/i.test(district) ? "Hyderabad" : district && /medchal/i.test(district) ? "Medchal–Malkajgiri" : "Check district",
        ...(pinMatch ? { directoryPin: pinMatch[1].replace(/\s/g, "") } : {}),
        ...(businessDomain ? { businessDomain } : {}),
        ...(district ? { addressClues: { district } } : {}),
        sources: [`${sourceUrl}#page=${page}`],
        status: "Needs review",
      });
    }
  }
  return candidates;
}

/**
 * Fetch and parse a secondary public HTML vendor directory with robots.txt and timeout recovery.
 */
export async function fetchSecondaryDirectory(
  url: string = secondarySources.pmsuryaghar,
  get = publicGet,
  timeoutMs = 10000
): Promise<{ candidates: Candidate[]; step: { source: string; message: string } }> {
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    const parsed = new URL(url);
    const policy = await get(parsed.origin + "/robots.txt", signal);
    if (policy.status >= 300 && policy.status < 400) {
      return { candidates: [], step: { source: url, message: "Secondary source redirected · skipped" } };
    }
    await checkPolicy(policy);
    const res = await get(url, signal);
    if (!res.ok || !res.headers.get("content-type")?.includes("text/html")) {
      return { candidates: [], step: { source: url, message: "Secondary source unavailable · continuing with primary directory" } };
    }
    const html = await res.text();
    const candidates = parseVendorTable(html, url);
    return {
      candidates,
      step: {
        source: url,
        message: candidates.length
          ? `${candidates.length} candidates parsed from secondary public source`
          : "No parseable vendor rows on secondary page · continuing with primary directory",
      },
    };
  } catch {
    return {
      candidates: [],
      step: { source: url, message: "Secondary source unavailable or restricted · continuing with primary directory" },
    };
  }
}
