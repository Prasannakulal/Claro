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

export function coreCompanyName(name: string): string {
  return normalizeCompanyKey(name)
    .replace(/\b(?:pvt|ltd|llp|india|co|inc)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function nameSimilarity(a: string, b: string): number {
  const ta = new Set(coreCompanyName(a).split(" ").filter(Boolean));
  const tb = new Set(coreCompanyName(b).split(" ").filter(Boolean));
  if (!ta.size || !tb.size) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / Math.max(ta.size, tb.size);
}

function candidateDistrict(c: Candidate): string {
  const zone = (c as Candidate & { serviceZone?: string }).serviceZone;
  return (c.addressClues?.district || zone || (c.locationHint !== "Check district" ? c.locationHint : "")).toLowerCase();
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

export type DoubtfulPair = { existing: Candidate; incoming: Candidate; similarity: number };

export function mergeCandidates(primary: Candidate[], secondary: Candidate[]) {
  const merged = primary.map(c => ({
    ...c,
    sources: [...c.sources],
    ...(c.addressClues ? { addressClues: { ...c.addressClues } } : {}),
  }));
  const byReg = new Map<string, Candidate>();
  const byDomain = new Map<string, Candidate>();
  const byName = new Map<string, Candidate[]>();

  for (const c of merged) {
    byReg.set(c.registration, c);
    if (c.businessDomain) byDomain.set(c.businessDomain, c);
    const key = normalizeCompanyKey(c.name);
    if (key) {
      const list = byName.get(key) ?? [];
      list.push(c);
      byName.set(key, list);
    }
  }

  let duplicatesMerged = 0;
  let added = 0;
  const doubtfulPairs: DoubtfulPair[] = [];

  for (const s of secondary) {
    if (s.conflict) continue;
    const key = normalizeCompanyKey(s.name);
    const sDist = candidateDistrict(s);

    let existing =
      byReg.get(s.registration) ??
      (s.businessDomain ? (() => {
        const dMatch = byDomain.get(s.businessDomain);
        if (!dMatch) return undefined;
        const dDist = candidateDistrict(dMatch);
        return dDist && sDist && dDist === sDist ? dMatch : undefined;
      })() : undefined) ??
      (key ? (byName.get(key) ?? []).find(c =>
        !c.conflict &&
        ((c.directoryPin && s.directoryPin && c.directoryPin === s.directoryPin) ||
         ((!c.directoryPin || !s.directoryPin) && (!candidateDistrict(c) || !sDist || candidateDistrict(c) === sDist)))
      ) : undefined);

    if (existing && existing.registration === s.registration && normalizeCompanyKey(existing.name) !== key) {
      existing.conflict = true;
      for (const src of s.sources) {
        if (!existing.sources.includes(src)) existing.sources.push(src);
      }
      continue;
    }

    if (!existing && sDist) {
      let bestSim = 0;
      let bestMatch: Candidate | undefined;
      for (const c of merged) {
        if (c.conflict || candidateDistrict(c) !== sDist) continue;
        if (c.directoryPin && s.directoryPin && c.directoryPin !== s.directoryPin) continue;
        const sim = nameSimilarity(c.name, s.name);
        if (sim > bestSim) {
          bestSim = sim;
          bestMatch = c;
        }
      }
      if (bestMatch && bestSim >= 0.85) {
        existing = bestMatch;
      } else if (bestMatch && bestSim >= 0.6) {
        doubtfulPairs.push({ existing: bestMatch, incoming: s, similarity: bestSim });
      }
    }

    if (existing) {
      duplicatesMerged++;
      for (const src of s.sources) {
        if (!existing.sources.includes(src)) existing.sources.push(src);
      }
      if (!existing.businessDomain && s.businessDomain) {
        existing.businessDomain = s.businessDomain;
        byDomain.set(s.businessDomain, existing);
      }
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
      if (copy.businessDomain) byDomain.set(copy.businessDomain, copy);
      if (key) {
        const list = byName.get(key) ?? [];
        list.push(copy);
        byName.set(key, list);
      }
      added++;
    }
  }

  return { candidates: merged, duplicatesMerged, added, doubtfulPairs };
}
