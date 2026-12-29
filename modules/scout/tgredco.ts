import {directoryDomain} from "./domains.ts";
export const parserVersion=2;
export const directory = "https://tgredco.telangana.gov.in/Updates_2026/List_of_Empanelled_Suppliers_2026.pdf";
export type Page = { page: number; text: string };
export type AddressClues = {
  district?: string;
  plot?: string;
  locality?: string;
};
export type Candidate = {
  serviceZone?:string;
  registration: string;
  name: string;
  locationHint: string;
  directoryPin?:string;
  businessDomain?:string;
  addressClues?: AddressClues;
  sources: string[];
  conflict?: boolean;
  status: "Needs review";
};

const districtPatterns: [RegExp, string][] = [
  [/medchal|malkajgiri/i, "Medchal–Malkajgiri"],
  [/hanumakonda|hanamkonda/i, "Hanumakonda"],
  [/warangal/i, "Warangal"],
  [/ranga\s*reddy|rangareddy/i, "Ranga Reddy"],
  [/sangareddy/i, "Sangareddy"],
  [/karimnagar/i, "Karimnagar"],
  [/nizamabad/i, "Nizamabad"],
  [/khammam/i, "Khammam"],
  [/nalgonda/i, "Nalgonda"],
  [/mahabubnagar|mahbubnagar/i, "Mahabubnagar"],
  [/siddipet/i, "Siddipet"],
  [/suryapet/i, "Suryapet"],
  [/nirmal/i, "Nirmal"],
  [/adilabad/i, "Adilabad"],
  [/hyderabad/i, "Hyderabad"],
  [/secunderabad|sec'bad/i, "Secunderabad"],
  [/pune/i, "Pune"],
  [/nagpur/i, "Nagpur"],
  [/nashik/i, "Nashik"],
  [/thane/i, "Thane"],
  [/visakhapatnam|vizag/i, "Visakhapatnam"],
  [/vijayawada/i, "Vijayawada"],
  [/guntur/i, "Guntur"],
  [/indore/i, "Indore"],
  [/bhopal/i, "Bhopal"],
];

// A street named after a city does not establish the business district.
function addressOnly(row:string){
  return row.replace(/\b(?:warangal|hyderabad|karimnagar|khammam|nalgonda|sangareddy|nizamabad|medchal|secunderabad)\s+(?:(?:x|cross|highway|main)\s+)?(?:roads?|rd\.?|highway)\b/gi," ");
}
function extractDistrict(row: string): string | undefined {
  row=addressOnly(row);
  for (const [pattern, label] of districtPatterns) {
    if (pattern.test(row)) return label;
  }
  return undefined;
}

export function usableLocality(value:string,name:string){
  const clean=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,"");
  if(/^(?:#|\d+(?:st|nd|rd|th)?\b|(?:road|floor|shop|door|block|flat|plot|office|flot|ground|first|second|third|near|opposite|beside|behind)\b)/i.test(value))return false;
  return !/^m\s*\/\s*s\b/i.test(value) && !!clean(value) &&
    !clean(value).includes(clean(name)) && !clean(name).includes(clean(value));
}

function extractAddressClues(row: string, name: string): AddressClues | undefined {
  const body=row.trim().replace(/^m\s*\/\s*s\.?\s*/i,"").replace(/\s+/g," ");
  const prefix=name.replace(/\s+/g," ");
  const withoutName=body.startsWith(prefix)?body.slice(prefix.length):body;
  const cleaned = withoutName.split(/\b5\d{2}[ \t]?\d{3}\b/)[0]
    .replace(/\b\d{10}\b/g, " ")
    .replace(/\S+@\S+/g, " ")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const district = extractDistrict(cleaned);
  const plotMatch = cleaned.match(/\b(?:plot|h\.?\s*no\.?|d\.?\s*no\.?|flat|sy\.?\s*no\.?)\s*(?:no\.?\s*)?[:#-]?\s*([a-z0-9/-]{1,18})/i);
  const plot = plotMatch?.[1]?.replace(/[,.;]+$/, "");
  const parts = cleaned
    .replace(/\b5\d{2}[ \t]?\d{3}\b/g, "")
    .split(/,|\n/)
    .map(p => p.trim())
    .filter(p => p.length >= 3 && !/^(?:telangana|india|t\.?s\.?|andhra pradesh|maharashtra|dist\.?)$/i.test(p));
  const locality = parts.find(p =>
    usableLocality(p,name) && !extractDistrict(p) &&
    !/\b(?:plot|h\.?\s*no|d\.?\s*no|flat|sy\.?\s*no)\b/i.test(p) &&
    (!district || p.toLowerCase() !== district.toLowerCase()) &&
    /[a-z]{3}/i.test(p)
  )?.slice(0, 60);
  if (!district && !plot && !locality) return undefined;
  return {
    ...(district ? { district } : {}),
    ...(plot ? { plot } : {}),
    ...(locality ? { locality } : {}),
  };
}

function locationHint(row: string) {
  row=addressOnly(row.replace(/\s+/g," "));
  if (/medchal|malkajgiri/i.test(row)) return "Medchal–Malkajgiri";
  if (/ranga\s*reddy|sangareddy/i.test(row)) return "Check district";
  if (/hyderabad/i.test(row)) return "Hyderabad";
  if (/secunderabad|sec'bad/i.test(row)) return "Secunderabad";
  return "Check district";
}

// Extract only the business name and location clue. Never persist contact columns.
function businessName(row: string) {
  const [first, second = ""] = row.trim().replace(/^m\s*\/\s*s\.?\s*/i, "").split(/\n+/);
  let name = /^no\.?\s*\d/i.test(second.trim())?first.replace(/\s+[HD]\.?$/i,""):first;
  if(/^(?:solutions?|systems?)(?:\s+(?:pvt\.?|private)\s+(?:ltd\.?|limited))?$/i.test(second.trim()))
    name+=" "+second.trim();
  const continuation=second.trim().match(/^(Energy\s+Pvt\.?\s+Ltd\.?|Distributors)(?=,|\s+#|$)/i);
  if(continuation && !first.trim().endsWith(","))name+=" "+continuation[1];
  if (/^(?:India\s+)?(?:Pvt\.?\s+)?(?:Ltd\.?|Limited|LLP)\b/i.test(second.trim()))
    name += " " + second.trim().split(",")[0];
  name = name.split(/,|\s+(?=(?:H\.?\s*No\.?|Plot\b|Flat\b|#|D\.?No\b|\d+-\d+))/i)[0].trim();
  if (/^CONSTRUCTIONS$/i.test(second.trim())) name += " " + second.trim();
  return /[a-z]{2}/i.test(name) && !/\S@\S|\d{8}|https?:/i.test(name) ? name : "";
}

export function parseDirectory(pages: Page[], onRow?:(id:string,row:string)=>void) {
  const records = new Map<string, Candidate>();
  const issues: string[] = [];
  let duplicates = 0;
  for (const {page, text} of pages) {
    // PM Surya Ghar rows have no unique supplier ID. They must still end the preceding row.
    const cleaned = text.replace(/\r/g,"").split("TELANGANA RENEWABLE ENERGY DEVELOPMENT CORPORATION")[0];
    const entries = cleaned.split(/\b(TSRE\s*\d{6,}|PM\s+SURYA\s+GHAR)\b/i);
    const skipped = entries.filter((x,i)=>i%2===1 && /^PM/i.test(x)).length;
    if (skipped) issues.push("Page " + page + " · " + skipped + " scheme rows omitted without TSRE IDs");
    if (entries.length === 1) issues.push("No registration IDs on page " + page);
    for (let i = 1; i < entries.length; i += 2) {
      const registration = entries[i].replace(/\s/g, "").toUpperCase();
      if (!registration.startsWith("TSRE")) continue;
      onRow?.(registration,entries[i+1]);
      const row = entries[i + 1].trim().split(/\b\d{10}\b|\S+@\S+/)[0];
      const pins=[...new Set([...row.matchAll(/\b5\d{2}[ \t]?\d{3}\b/g)].map(m=>m[0].replace(/\s/g,"")))];
      const directoryPin=pins.length===1?pins[0]:undefined;
      const businessDomain=directoryDomain(entries[i+1]);
      const name = businessName(row);
      if (!name) {
        issues.push("Check name for " + registration + " on page " + page);
        continue;
      }
      const addressClues = extractAddressClues(row, name);
      const source = directory + "#page=" + page;
      const existing = records.get(registration);
      if (existing) {
        if(existing.businessDomain!==businessDomain) delete existing.businessDomain;
        if(existing.directoryPin!==directoryPin) delete existing.directoryPin;
        if (existing.name.toLowerCase() !== name.toLowerCase()) {
          existing.conflict = true;
          if (!existing.sources.includes(source)) existing.sources.push(source);
          issues.push("Conflicting names for " + registration + " on page " + page);
          continue;
        }
        duplicates++;
        if (!existing.sources.includes(source)) existing.sources.push(source);
      } else {
        records.set(registration, { registration, name, ...(businessDomain?{businessDomain}:{}), ...(directoryPin?{directoryPin}:{}), ...(addressClues?{addressClues}:{}), locationHint: locationHint(row),
          sources: [source], status: "Needs review" });
      }
    }
  }
  return { candidates: [...records.values()], duplicates, issues, parserVersion };
}
