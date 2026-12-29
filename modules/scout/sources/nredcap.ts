import { readFile } from "node:fs/promises";
import { directoryDomain } from "../domains.ts";
import { readPages } from "../pdf.ts";
import type { AddressClues, Candidate, Page } from "../tgredco.ts";

/**
 * Official NREDCAP 2024-25 empanelled solar suppliers PDF for Andhra Pradesh.
 *
 * Note on offline/local PDF usage:
 * `nredcap.in` fails strict Node.js TLS verification (`UNABLE_TO_VERIFY_LEAF_SIGNATURE`)
 * because the server does not serve its intermediate SSL certificate. Rather than disabling
 * TLS certificate checks (`rejectUnauthorized: false`), we keep strict HTTPS everywhere and
 * read a manually downloaded copy from `data/List_of_Suppliers_for_1_500KWp_Grid_Connected_Solar_Systems.pdf`.
 */
export const nredcapPdfUrl =
  "https://nredcap.in/PDFs/2025/List_of_Suppliers_for_1_500KWp_Grid_Connected_Solar_Systems.pdf";
export const localNredcapPath =
  "data/List_of_Suppliers_for_1_500KWp_Grid_Connected_Solar_Systems.pdf";

const apDistricts: [RegExp, string][] = [
  [/visakhapatnam|vizag/i, "Visakhapatnam"],
  [/vijayawada/i, "Vijayawada"],
  [/guntur/i, "Guntur"],
  [/tirupati/i, "Tirupati"],
  [/kurnool/i, "Kurnool"],
  [/kakinada/i, "Kakinada"],
  [/ongole|prakasam/i, "Ongole"],
  [/srikakulam/i, "Srikakulam"],
  [/bapatla/i, "Bapatla"],
  [/nellore/i, "Nellore"],
  [/rajahmundry|rajamahendravaram/i, "Rajahmundry"],
  [/anantapur/i, "Anantapur"],
  [/kadapa/i, "Kadapa"],
];

function extractApDistrict(text: string): string | undefined {
  for (const [re, label] of apDistricts) {
    if (re.test(text)) return label;
  }
  return undefined;
}

export function parseNredcap(pages: Page[], sourceUrl = nredcapPdfUrl): Candidate[] {
  const candidates: Candidate[] = [];
  for (const { page, text } of pages) {
    if (!text.trim()) continue;
    const cleaned = text.replace(/\r/g, "");
    const parts = cleaned.split(/\n(\d{1,3})\n(?=M\/s)/i);
    for (let i = 1; i < parts.length; i += 2) {
      const slNo = parts[i].trim();
      const block = (parts[i + 1] ?? "").split(/\n\s*1-\d+KWp\b/i)[0].trim();
      if (!block) continue;

      const lines = block.split(/\n+/).map(l => l.trim()).filter(Boolean);
      const rawName = lines[0]?.replace(/^m\s*\/\s*s\.?\s*/i, "").replace(/[,.;]+$/, "").trim() ?? "";
      if (rawName.length < 3 || !/[a-z]{3}/i.test(rawName)) continue;

      // Strip personal email addresses and phone numbers before extracting clues
      const businessDomain = directoryDomain(block.replace(/\s*@\s*/g, "@"));
      const safeText = block.replace(/\b\d{10}\b/g, " ").replace(/Email(?:\s*Id)?\s*:.*$/gim, " ");
      const pinMatch = safeText.match(/\b(5\d{2}[ \t]?\d{3})\b/);
      const directoryPin = pinMatch ? pinMatch[1].replace(/\s/g, "") : undefined;
      const district = extractApDistrict(safeText);
      const plotMatch = safeText.match(/\b(?:plot|d\.?\s*no|dr\.?\s*no|sy\.?\s*no|villa|door\s*no|#)\s*(?:no\.?\s*)?[:#-]?\s*([a-z0-9/-]{1,18})/i);
      const plot = plotMatch?.[1]?.replace(/[,.;]+$/, "");

      const addressClues: AddressClues | undefined =
        district || plot ? { ...(district ? { district } : {}), ...(plot ? { plot } : {}) } : undefined;

      candidates.push({
        registration: `NREDCAP-${slNo.padStart(3, "0")}`,
        name: rawName,
        locationHint: "Check district",
        ...(directoryPin ? { directoryPin } : {}),
        ...(businessDomain ? { businessDomain } : {}),
        ...(addressClues ? { addressClues } : {}),
        sources: [`${sourceUrl}#page=${page}`],
        status: "Needs review",
      });
    }
  }
  return candidates;
}

export async function loadLocalNredcap(path = localNredcapPath): Promise<Candidate[]> {
  try {
    const bytes = await readFile(path);
    const pages = await readPages(bytes);
    return parseNredcap(pages);
  } catch {
    return [];
  }
}
