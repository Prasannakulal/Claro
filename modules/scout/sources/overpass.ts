import {relevantMapName,solarTerms} from "./map-filter.ts";
import { businessHost } from "../domains.ts";
import type { Candidate } from "../tgredco.ts";

const overpassUrl = "https://overpass-api.de/api/interpreter";

type OverpassElement = {
  type: "node" | "way" | "relation";
  id: number;
  tags?: Record<string, string>;
};

export function parseOverpassElements(elements: OverpassElement[], district: string): Candidate[] {
  const candidates: Candidate[] = [];
  const seen = new Set<string>();

  for (const el of elements) {
    const tags = el.tags ?? {};
    const name = (tags.name || tags["name:en"] || "").trim();
    if (!name || name.length < 3 || /@|\d{8}|https?:/i.test(name)) continue;
    if(!relevantMapName(name)||tags.leisure||tags.sport||tags.tourism||tags.amenity||
      /^(?:residential|apartments|hotel|school)$/i.test(tags.building??""))continue;
    if(tags.power || tags["generator:source"] || tags["plant:source"])continue;
    if(tags["addr:country"] && !/^(IN|India)$/i.test(tags["addr:country"]))continue;
    const key = name.toLowerCase().replace(/[^a-z0-9]+/g, "");
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const rawSite = tags.website || tags["contact:website"] || tags.url || "";
    const parsedSite = rawSite ? URL.parse(rawSite.startsWith("http") ? rawSite : `https://${rawSite}`) : null;
    const siteHost = parsedSite ? businessHost(parsedSite.hostname) : undefined;
    const rawEmail = tags.email || tags["contact:email"] || "";
    const emailHost = rawEmail.includes("@") ? businessHost(rawEmail.split("@")[1] ?? "") : undefined;
    const businessDomain = siteHost || emailHost;

    const rawPin = (tags["addr:postcode"] || "").replace(/\s+/g, "");
    const directoryPin = /^[1-9]\d{5}$/.test(rawPin) ? rawPin : undefined;
    const locality = (tags["addr:suburb"] || tags["addr:street"] || tags["addr:city"] || "").trim().slice(0, 60) || undefined;
    const plot = (tags["addr:housenumber"] || "").trim().slice(0, 18) || undefined;

    candidates.push({
      registration: `OSM-${el.type.toUpperCase()}-${el.id}`,
      name,
      locationHint: district === "Hyderabad" || district === "Medchal–Malkajgiri" ? district : "Check district",
      ...(directoryPin ? { directoryPin } : {}),
      ...(businessDomain ? { businessDomain } : {}),
      addressClues: {
        district,
        ...(plot ? { plot } : {}),
        ...(locality ? { locality } : {}),
      },
      sources: [`https://www.openstreetmap.org/${el.type}/${el.id}`],
      status: "Needs review",
    });
  }

  return candidates;
}

/**
 * Zero-API-key public business discovery via OpenStreetMap Overpass API.
 * Queries solar/renewable businesses in the named Indian district/city and recovers gracefully on outages.
 */
export async function scoutOverpass(
  district: string,
  limit = 25,
  send = fetch
): Promise<{ candidates: Candidate[]; step: { source: string; message: string } }> {
  const cleanDistrict = district.replace(/["\\]/g, "").trim();
  const query = `[out:json][timeout:12];
area["ISO3166-1"="IN"]["boundary"="administrative"]->.india;
rel(area.india)["boundary"="administrative"]["name"~"^${cleanDistrict}$",i];
map_to_area->.searchArea;
(
  node["name"~"${solarTerms}",i](area.searchArea);
  way["name"~"${solarTerms}",i](area.searchArea);
  relation["name"~"${solarTerms}",i](area.searchArea);
);
out tags ${Math.min(Math.max(limit * 2, 20), 60)};`;

  try {
    const res = await send(overpassUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "SupplierResearchBot/1.0",
      },
      body: new URLSearchParams({ data: query }).toString(),
      signal: AbortSignal.timeout(14000),
      redirect: "error",
    });
    if (!res.ok) {
      return {
        candidates: [],
        step: { source: overpassUrl, message: `OpenStreetMap Overpass returned HTTP ${res.status} · continuing` },
      };
    }
    const data = await res.json();
    const candidates = parseOverpassElements(Array.isArray(data?.elements) ? data.elements : [], district).slice(0, limit);
    return {
      candidates,
      step: {
        source: overpassUrl,
        message: candidates.length
          ? `${candidates.length} possible solar listings found via OpenStreetMap for ${district}`
          : `No solar businesses tagged on OpenStreetMap for ${district}`,
      },
    };
  } catch {
    return {
      candidates: [],
      step: { source: overpassUrl, message: "OpenStreetMap Overpass unavailable · continuing with saved sources" },
    };
  }
}
