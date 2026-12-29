function normalize(name: string) {
  return name.toLowerCase().replace(/\(p\)\s*(?=ltd\b|limited\b)/g," pvt ").replace(/&/g," and ").replace(/\bprivate\b/g,"pvt").replace(/\blimited\b/g,"ltd")
    .replace(/[^a-z0-9]+/g," ").trim();
}

export function sameCompanyName(directory:string, website:string){
  return !!normalize(directory) && normalize(directory)===normalize(website);
}

export function assess(name: string, text: string) {
  const key=normalize(name);
  const identity = !!key && (" " + normalize(text) + " ").includes(" " + key + " ");
  const service = text.split("\n").some(line =>
    /\bsolar\b/i.test(line) &&
    /\b(?:install(?:s|ing)? (?:rooftop )?solar|solar (?:rooftop |panel |pv |system )*install(?:ation|ations|ers?)|installation (?:of |and commissioning of )(?:rooftop )?solar)\b/i.test(line) &&
    !/\b(no|not|never|without|don['’]t|doesn['’]t|unavailable|discontinued|cannot|how to|guide|third.party)\b/i.test(line));
  const summary = !identity ? "Company name not found" :
    service ? "Name match · installation mentioned" : "Name match · service unclear";
  return { identity, installationMention: identity && service, summary };
}
