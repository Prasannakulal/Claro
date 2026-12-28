export const directory = "https://tgredco.telangana.gov.in/Updates_2026/List_of_Empanelled_Suppliers_2026.pdf";
export type Page = { page: number; text: string };
export type Candidate = {
  registration: string;
  name: string;
  locationHint: string;
  sources: string[];
  conflict?: boolean;
  status: "Needs review";
};

function locationHint(row: string) {
  if (/medchal|malkajgiri/i.test(row)) return "Medchal–Malkajgiri";
  if (/ranga\s*reddy|sangareddy/i.test(row)) return "Check district";
  if (/hyderabad/i.test(row)) return "Hyderabad";
  if (/secunderabad|sec'bad/i.test(row)) return "Secunderabad";
  return "Check district";
}

// Extract only the business name and location clue. Never persist contact columns.
function businessName(row: string) {
  const [first, second = ""] = row.trim().replace(/^m\s*\/\s*s\.?\s*/i, "").split(/\n+/);
  let name = first;
  if (/^(?:India\s+)?(?:Pvt\.?\s+)?(?:Ltd\.?|Limited|LLP)\b/i.test(second.trim()))
    name += " " + second.trim().split(",")[0];
  name = name.split(/,|\s+(?=(?:H\.?\s*No\.?|Plot\b|Flat\b|#|D\.?No\b|\d+-\d+))/i)[0].trim();
  if (/^CONSTRUCTIONS$/i.test(second.trim())) name += " " + second.trim();
  return /[a-z]{2}/i.test(name) && !/\S@\S|\d{8}|https?:/i.test(name) ? name : "";
}

export function parseDirectory(pages: Page[]) {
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
      const row = entries[i + 1].trim().split(/\b\d{10}\b|\S+@\S+/)[0];
      const name = businessName(row);
      if (!name) {
        issues.push("Check name for " + registration + " on page " + page);
        continue;
      }
      const source = directory + "#page=" + page;
      const existing = records.get(registration);
      if (existing) {
        if (existing.name.toLowerCase() !== name.toLowerCase()) {
          existing.conflict = true;
          if (!existing.sources.includes(source)) existing.sources.push(source);
          issues.push("Conflicting names for " + registration + " on page " + page);
          continue;
        }
        duplicates++;
        if (!existing.sources.includes(source)) existing.sources.push(source);
      } else {
        records.set(registration, { registration, name, locationHint: locationHint(row),
          sources: [source], status: "Needs review" });
      }
    }
  }
  return { candidates: [...records.values()], duplicates, issues };
}
