import { parse, type DefaultTreeAdapterMap } from "parse5";

// Only reviewed targets are eligible. No arbitrary URLs from goal text or page content.
export const targets = new Map([
  ["TSRE180005", "https://aditisolar.in/contact/"],
  ["TSRE180027", "https://www.foursolar.com/"],
]);

export function visibleText(html: string) {
  const skip = new Set(["script","style","nav","form","template","svg","noscript","head","iframe"]);
  const blocks = new Set(["p","div","section","li","br","h1","h2","h3","footer","address"]);
  const tokens: string[] = [];
  function walk(node: DefaultTreeAdapterMap["node"]) {
    if ("value" in node && node.nodeName === "#text") tokens.push(node.value.replace(/\s+/g," "));
    if ("tagName" in node && (skip.has(node.tagName) ||
      node.attrs.some(a => a.name === "hidden" || (a.name === "aria-hidden" && a.value === "true")))) return;
    const block = blocks.has(node.nodeName);
    if (block) tokens.push("\n");
    if ("childNodes" in node) node.childNodes.forEach(walk);
    if (block) tokens.push("\n");
  }
  walk(parse(html));
  return tokens.join("").split("\n").map(line=>line.trim()).filter(Boolean).join("\n");
}

async function boundedText(response: Response, limit: number) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Missing response body");
  let size = 0;
  const chunks = [];
  while (true) {
    const {value,done} = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error("Response too large");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function fetchSite(id: string, request = fetch) {
  const url = targets.get(id);
  if (!url) throw new Error("Unknown site");
  const get = (link:string) => request(link, {redirect:"error",signal:AbortSignal.timeout(10000),
    headers:{"User-Agent":"SupplierResearchBot/1.0"}});
  const rules = await get(new URL("/robots.txt",url).href);
  if (rules.status !== 404) {
    if (!rules.ok || !rules.headers.get("content-type")?.includes("text/plain"))
      throw new Error("Cannot verify robots policy");
    const policy = (await boundedText(rules, 256000)).replace(/#.*$/gm,"");
    // Deliberately defer to manual review for any restrictions, even on unrelated paths.
    if (/^\s*(disallow|crawl-delay|request-rate)\s*:[ \t]*\S/im.test(policy))
      throw new Error("Restricted robots policy. Review manually.");
  }
  await new Promise(resolve=>setTimeout(resolve,2000));
  const page = await get(url);
  if (!page.ok || !page.headers.get("content-type")?.includes("text/html"))
    throw new Error("Expected HTML, received HTTP " + page.status);
  const text = visibleText(await boundedText(page, 2000000));
  if (!text) throw new Error("No readable content");
  return text;
}
