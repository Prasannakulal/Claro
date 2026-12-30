import {excludedClaim,serviceExcerpt} from "./claims.ts";
function normalize(name: string) {
  return name.toLowerCase().replace(/\(p\)\s*(?=ltd\b|limited\b)/g," pvt ").replace(/&/g," and ").replace(/\bprivate\b/g,"pvt").replace(/\blimited\b/g,"ltd")
    .replace(/[^a-z0-9]+/g," ").trim();
}

export function sameCompanyName(directory:string, website:string){
  return !!normalize(directory) && normalize(directory)===normalize(website);
}

export const missingIdentity="Company name not found";

export function assess(name: string, text: string) {
  const key=normalize(name);
  const identity = !!key && (" " + normalize(text) + " ").includes(" " + key + " ");
  const phrase=/\b(?:install(?:s|ing)? (?:rooftop )?solar|solar (?:rooftop |panel |pv |system )*install(?:ation|ations|ers?)|installation (?:of |and commissioning of )(?:rooftop )?solar|solar\s+rooftop(?:\s+(?:systems?|plants?|solutions?))?|rooftop\s+solar\s+(?:systems?|power\s+plants?|solutions?|projects?))\b/i;
  const lines = text.split(/[\n]|(?<=[.!?])\s+/);
  const relevant=lines.filter(line=>!excludedClaim(line));
  const service=relevant.find(line =>
    /\bsolar\b/i.test(line) &&
    phrase.test(line) &&
    !/\b(no|not|never|without|don['’]t|doesn['’]t|unavailable|discontinued|cannot|how to|guide|third.party)\b/i.test(line));
  const epc=identity && relevant.some(line=>
    /\b(?:we (?:provide|offer|deliver) )?solar\s+EPC(?:\s+(?:services?|solutions?|contractor|projects?))?\b/i.test(line) &&
    !/\b(?:no|not|never|without|third.party|discontinued|unavailable)\b/i.test(line));
  const excerpt=identity?relevant.map(serviceExcerpt).find(Boolean):undefined;
  const summary = !identity ? missingIdentity :
    service ? "Name match · installation mentioned" : epc ? "Name match · EPC mentioned" : "Name match · service unclear";
  // Only retain allowlisted service words, never free-form page text.
  const quote=identity ? service?.match(phrase)?.[0] ?? (epc?text.match(/solar EPC services/i)?.[0]:undefined) : undefined;
  const direct=!!quote && !!service && /\bwe install (?:rooftop )?solar (?:panels|systems|pv)\b/i.test(service);
  return { identity, installationMention: identity && !!service, summary, quote:direct||epc?quote:excerpt??quote, direct,epc };
}
