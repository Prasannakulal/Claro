import {parse,type DefaultTreeAdapterMap} from "parse5";
import {setTimeout as wait} from "node:timers/promises";
import {assess} from "../analyst/evidence.ts";
import {businessHost} from "./domains.ts";
import {publicGet} from "./public-page.ts";
import {checkPolicy,visibleText} from "./website.ts";
import type {Candidate} from "./tgredco.ts";
import type {PageFinding} from "./research.ts";

export type SearchProvider = { provider: "brave" | "serper" | "tavily"; key: string };

export function searchProviders(env:Record<string,string|undefined>=process.env){
  const providers:SearchProvider[]=[];
  for(const provider of ["serper","tavily","brave"] as const){
    const key=env[provider==="brave"?"BRAVE_SEARCH_API_KEY":provider.toUpperCase()+"_API_KEY"]?.trim();
    if(key)providers.push({provider,key});
  }
  return providers;
}

export function activeSearchProvider(env:Record<string,string|undefined>=process.env):SearchProvider|null {
  return searchProviders(env)[0]??null;
}

function extractHostsFromUrls(urls: unknown[]): string[] {
  const hosts = new Set<string>();
  for (const raw of urls) {
    const u = typeof raw === "string" ? URL.parse(raw) : null;
    if (!u || u.protocol !== "https:" || u.username || u.password || u.port) continue;
    const host = businessHost(u.hostname);
    if (host) hosts.add(host);
  }
  return [...hosts].slice(0, 2);
}

export async function searchHosts(c:Candidate,keyOrProvider:string|SearchProvider,send=fetch){
  const cfg: SearchProvider | null =
    typeof keyOrProvider === "string"
      ? (keyOrProvider ? { provider: "brave", key: keyOrProvider } : null)
      : keyOrProvider;
  if(!cfg?.key||c.conflict)return [];
  const district = c.addressClues?.district || c.serviceZone || c.locationHint;
  const q = `${c.name} ${district} solar official website`;

  if (cfg.provider === "serper") {
    const result = await send("https://google.serper.dev/search", {
      method: "POST",
      headers: { "X-API-KEY": cfg.key, "Content-Type": "application/json" },
      body: JSON.stringify({ q, gl: "in", num: 5 }),
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!result.ok) throw Error("Search unavailable");
    const data = await result.json();
    return extractHostsFromUrls((data.organic ?? []).map((item: { link?: string }) => item.link));
  }

  if (cfg.provider === "tavily") {
    const result = await send("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: cfg.key, query: q, max_results: 5, search_depth: "basic" }),
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!result.ok) throw Error("Search unavailable");
    const data = await result.json();
    return extractHostsFromUrls((data.results ?? []).map((item: { url?: string }) => item.url));
  }

  const url=new URL("https://api.search.brave.com/res/v1/web/search");
  url.search=new URLSearchParams({q,count:"5",country:"IN"}).toString();
  const result=await send(url,{headers:{"X-Subscription-Token":cfg.key,Accept:"application/json"},
    redirect:"error",signal:AbortSignal.timeout(5000)});
  if(!result.ok)throw Error("Search unavailable");
  const data = await result.json();
  return extractHostsFromUrls((data.web?.results ?? []).map((item: { url?: string }) => item.url));
}

// Only follow public information pages on the exact same origin.
export function infoLinks(html:string,base:string){
  const links=new Set<string>();
  function walk(node:DefaultTreeAdapterMap["node"]){
    if("tagName" in node && node.tagName==="a"){
      const href=node.attrs.find(a=>a.name==="href")?.value;
      const link=href?URL.parse(href,base):null;
      if(link && link.origin===new URL(base).origin && !link.username && !link.password && !link.search &&
        /^\/(?:about|contact|services?|solar|rooftop|projects?|installation|epc)[a-z0-9_./-]{0,90}$/i.test(link.pathname))
        links.add(link.origin+link.pathname);
    }
    if("childNodes" in node)node.childNodes.forEach(walk);
  }
  walk(parse(html));
  return [...links].sort((a,b)=>Number(!a.includes("contact"))-Number(!b.includes("contact"))).slice(0,3);
}

export function guessCandidateDomains(name: string): string[] {
  const slug = name
    .toLowerCase()
    .replace(/^m\s*\/\s*s\.?\s*/i, "")
    .replace(/\b(?:private|pvt|limited|ltd|llp|india|enterprises?|systems?|solutions?|services?|industries)\b/g, " ")
    .replace(/[^a-z0-9]+/g, "");
  if (slug.length < 4 || slug.length > 32) return [];
  return [`${slug}.in`, `${slug}.com`, `${slug}.co.in`].filter(h => !!businessHost(h));
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function validateAddressSignals(c: Candidate, text: string) {
  const signals: string[] = [];
  const webPins = [...new Set([...text.matchAll(/\b([1-9]\d{2})[ \t]?(\d{3})\b/g)].map(m => m[1] + m[2]))];
  let matchedPin = false;
  let pinMismatch = false;
  if (c.directoryPin && webPins.length) {
    if (webPins.includes(c.directoryPin)) {
      matchedPin = true;
      signals.push("PIN matches");
    } else {
      pinMismatch = true;
      signals.push("PIN differs");
    }
  }
  const plot = c.addressClues?.plot;
  let matchedPlot = false;
  if (plot && new RegExp(`\\b(?:plot|h\\.?\\s*no\\.?|d\\.?\\s*no\\.?|flat|sy\\.?\\s*no\\.?)\\s*(?:no\\.?\\s*)?[:#-]?\\s*${escapeRegex(plot)}\\b`, "i").test(text)) {
    matchedPlot = true;
    signals.push("Plot matches");
  }
  const locality = c.addressClues?.locality;
  let matchedLocality = false;
  if (locality && locality.length >= 4 && new RegExp(`\\b${escapeRegex(locality)}\\b`, "i").test(text)) {
    matchedLocality = true;
    signals.push("Locality matches");
  }
  const district = c.addressClues?.district || c.serviceZone || (c.locationHint !== "Check district" ? c.locationHint : undefined);
  if (district && new RegExp(`\\b${escapeRegex(district.replace("–", "[–-]"))}\\b`, "i").test(text)) {
    signals.push("District matches");
  }
  if (/\b(?:36|37|27|23)[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/.test(text)) {
    signals.push("GSTIN published");
  }
  const addressMatch: "exact" | "partial" | "mismatch" | "unconfirmed" =
    pinMismatch ? "mismatch" :
    matchedPin && (matchedPlot || matchedLocality) ? "exact" :
    matchedPin || matchedPlot || matchedLocality ? "partial" : "unconfirmed";
  return { signals, matchedPin, addressMatch };
}

export async function discover(c:Candidate,hosts:string[],deadline:number,get=publicGet,delay=2000,method:"directory"|"search"|"guess"="search"){
  if(c.conflict)return;
  const domain=c.businessDomain&&businessHost(c.businessDomain);
  for(const host of hosts){
    if(host!==businessHost(host))continue;
    for(const prefix of ["","www."]){
      const base="https://"+prefix+host+"/";
      const signal=()=>AbortSignal.timeout(Math.max(1,Math.min(6000,deadline-Date.now())));
      if(Date.now()>=deadline)return;
      let policy:Response;
      try{policy=await get(base+"robots.txt",signal())}catch{continue}
      if(policy.status>=300&&policy.status<400)continue;
      let policyState: { singlePageOnly: boolean; disallowed: string[] };
      try{policyState = await checkPolicy(policy)}catch{break}
      const urls=[base],pages:PageFinding[]=[];
      let best:PageFinding|undefined,matchedPin=false;
      let bestAddressMatch:"exact"|"partial"|"mismatch"|"unconfirmed"="unconfirmed";
      for(const source of urls){
        if(Date.now()+delay>=deadline)break;
        await wait(delay);
        try{
          const response=await get(source,signal());
          if(!response.ok||!response.headers.get("content-type")?.includes("text/html"))throw Error();
          const html=await response.text();
          if(source===base && !policyState.singlePageOnly){
            urls.push(...infoLinks(html,base).filter(u=>!policyState.disallowed.some(d=>new URL(u).pathname.startsWith(d))));
          }
          const text=visibleText(html);
          const hit=assess(c.name,text);
          const signals:string[]=[];
          if(host===domain)signals.push("Directory domain");
          const addr = hit.identity ? validateAddressSignals(c, text) : { signals: [], matchedPin: false, addressMatch: "unconfirmed" as const };
          if(addr.matchedPin) matchedPin=true;
          signals.push(...addr.signals);
          if(hit.direct)signals.push("Direct installation claim");
          if(hit.epc)signals.push("Direct EPC claim");
          const page={source,summary:hit.summary,quote:hit.quote,signals};
          pages.push(page);
          if(hit.identity && (!best||hit.installationMention||addr.addressMatch==="exact")){
            best=page;
            bestAddressMatch=addr.addressMatch;
          }
        }catch{pages.push({source,summary:"Unavailable or restricted",signals:[]})}
      }
      const zoneMention=c.serviceZone && method==="search" && pages.some(page=>
        page.summary.startsWith("Name match")&&page.signals.includes("District matches"));
      if(best && (host===domain||matchedPin||zoneMention)){
        const discoveryLabel = host===domain ? "Directory domain" : method==="guess" ? "Domain probe" : "Web search";
        return {registration:c.registration,name:c.name,kind:"Website",summary:best.summary,source:best.source,
          checked:new Date().toISOString(),pages,matchedPin:matchedPin?c.directoryPin:undefined,
          addressMatch:bestAddressMatch,
          discovery:discoveryLabel};
      }
      if(pages.some(p=>p.summary!=="Unavailable or restricted"))break;
    }
  }
}
