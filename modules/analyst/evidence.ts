function normalize(name: string) {
  return name.toLowerCase().replace(/\bprivate\b/g,"pvt").replace(/\blimited\b/g,"ltd")
    .replace(/[^a-z0-9]+/g," ").trim();
}

export function assess(name: string, text: string) {
  const identity = (" " + normalize(text) + " ").includes(" " + normalize(name) + " ");
  const service = text.split("\n").some(line =>
    /\bsolar (?:panel |pv )?install(?:ation|ations|ers?)\b/i.test(line) &&
    !/\b(no|not|never|without|don't|doesn't|unavailable|discontinued)\b/i.test(line));
  const summary = !identity ? "Name mismatch or missing" :
    service ? "Name match · installation mentioned" : "Name match · service unclear";
  return { identity, installationMention: identity && service, summary };
}
