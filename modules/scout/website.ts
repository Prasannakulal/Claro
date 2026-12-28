import { directory } from "./tgredco.ts";
import { parse, type DefaultTreeAdapterMap } from "parse5";

// Only reviewed targets are eligible. No arbitrary URLs from goal text or page content.
export const targets = new Map([
  ["TSRE180005", "https://aditisolar.in/contact/"],
  ["TSRE180027", "https://www.foursolar.com/"],
  ["TSRE180019", "https://www.buddingleafinfra.com/"],
  ["TSRE180023", "https://emugenergy.com/"],
  ["TSRE180036", "https://www.gles.in/"],
  ["TSRE180038", "https://www.greensecure.in/contact-us"],
  ["TSRE180056", "https://www.premierenergies.com/customer-enquiry"],
  ["TSRE180066", "https://www.scubeenergyinfra.com/contact.php"],
  ["TSRE180081", "https://solaridea.com/"],
  ["TSRE180088", "https://srisavitrsolar.com/"],
  ["TSRE180095", "https://sungrace.net/contact-us.php?page=contact-us"],
  ["TSRE180119", "https://www.solarbull.in/contact"],
  ["TSRE180165", "https://freyrenergy.com/contact-us/"],
  ["TSRE180166", "https://kapilpower.com/"],
  ["TSRE180173", "https://jaagruthi.in/contact-us/"],
  ["TSRE180182", "https://www.asthraprojects.com/contact.html"],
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

async function boundedBytes(response: Response, limit: number) {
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
  return Buffer.concat(chunks);
}

export async function fetchSite(id: string, request = fetch) {
  const url = targets.get(id);
  if (!url) throw new Error("Unknown site");
  const page = await download(url,request);
  if (!page.headers.get("content-type")?.includes("text/html")) throw new Error("Expected HTML");
  const text = visibleText((await boundedBytes(page, 2000000)).toString("utf8"));
  if (!text) throw new Error("No readable content");
  return text;
}

export async function fetchDirectory(request = fetch) {
  const page = await download(directory,request);
  return boundedBytes(page,25_000_000);
}

async function download(url:string, request:typeof fetch) {
  const get = (link:string) => request(link, {redirect:"error",signal:AbortSignal.timeout(10000),
    headers:{"User-Agent":"SupplierResearchBot/1.0"}});
  const rules = await get(new URL("/robots.txt",url).href);
  if (rules.status !== 404) {
    if (!rules.ok || !rules.headers.get("content-type")?.includes("text/plain"))
      throw new Error("Cannot verify robots policy");
    const policy = (await boundedBytes(rules, 256000)).toString("utf8").replace(/#.*$/gm,"");
    // Deliberately defer to manual review for any restrictions, even on unrelated paths.
    if (/^\s*(disallow|crawl-delay|request-rate)\s*:[ \t]*\S/im.test(policy))
      throw new Error("Restricted robots policy. Review manually.");
  }
  await new Promise(resolve=>setTimeout(resolve,2000));
  const page = await get(url);
  if (!page.ok) throw new Error("HTTP " + page.status);
  return page;
}
