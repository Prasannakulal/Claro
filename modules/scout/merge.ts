import type { AddressClues, Candidate } from "./tgredco.ts";

export function normalizeCompanyKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/^m\s*\/\s*s\.?\s*/i, "")
    .replace(/\(p\)\s*(?=ltd\b|limited\b)/g, " pvt ")
    .replace(/&/g, " and ")
    .replace(/\bprivate\b/g, "pvt")
    .replace(/\blimited\b/g, "ltd")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function mergeAddressClues(a?: AddressClues, b?: AddressClues): AddressClues | undefined {
  if (!a && !b) return undefined;
  const district = a?.district || b?.district;
  const plot = a?.plot || b?.plot;
  const locality = a?.locality || b?.locality;
  if (!district && !plot && !locality) return undefined;
  return {
    ...(district ? { district } : {}),
    ...(plot ? { plot } : {}),
    ...(locality ? { locality } : {}),
  };
}

export function mergeCandidates(primary: Candidate[], secondary: Candidate[]) {
  const merged = primary.map(c => ({
    ...c,
    sources: [...c.sources],
    ...(c.addressClues ? { addressClues: { ...c.addressClues } } : {}),
  }));
  const byReg = new Map<string, Candidate>();
  const byName = new Map<string, Candidate[]>();

  for (const c of merged) {
    byReg.set(c.registration, c);
    const key = normalizeCompanyKey(c.name);
    if (key) {
      const list = byName.get(key) ?? [];
      list.push(c);
      byName.set(key, list);
    }
  }

  let duplicatesMerged = 0;
  let added = 0;

  for (const s of secondary) {
    if (s.conflict) continue;
    const key = normalizeCompanyKey(s.name);
    const existing =
      byReg.get(s.registration) ??
      (key ? (byName.get(key) ?? []).find(c =>
        !c.conflict &&
        (!c.directoryPin || !s.directoryPin || c.directoryPin === s.directoryPin)
      ) : undefined);

    if (existing) {
      duplicatesMerged++;
      for (const src of s.sources) {
        if (!existing.sources.includes(src)) existing.sources.push(src);
      }
      if (!existing.businessDomain && s.businessDomain) existing.businessDomain = s.businessDomain;
      if (!existing.directoryPin && s.directoryPin) existing.directoryPin = s.directoryPin;
      if (existing.locationHint === "Check district" && s.locationHint !== "Check district") {
        existing.locationHint = s.locationHint;
      }
      existing.addressClues = mergeAddressClues(existing.addressClues, s.addressClues);
    } else {
      const copy: Candidate = {
        ...s,
        sources: [...s.sources],
        ...(s.addressClues ? { addressClues: { ...s.addressClues } } : {}),
      };
      merged.push(copy);
      byReg.set(copy.registration, copy);
      if (key) {
        const list = byName.get(key) ?? [];
        list.push(copy);
        byName.set(key, list);
      }
      added++;
    }
  }

  return { candidates: merged, duplicatesMerged, added };
}
