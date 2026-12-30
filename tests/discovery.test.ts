import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm,readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {parseDirectory} from "../modules/scout/tgredco.ts";
import {directoryDomain} from "../modules/scout/domains.ts";
import {publicAddress} from "../modules/scout/public-page.ts";
import {discover,infoLinks,searchHosts} from "../modules/scout/discovery.ts";
import {enrich} from "../modules/scout/enrich.ts";
import {evaluate} from "../modules/analyst/decisions.ts";

const c=parseDirectory([{page:1,text:"TSRE999999\nFixture Energy Pvt Ltd\nHyderabad 500001\nprivate@fixture-energy.in"}]).candidates[0];
const host="fixture-energy.in";
const query={district:"Hyderabad",count:5} as const;
const get=async(url:string)=>{
  if(url.endsWith("/robots.txt"))return new Response(null,{status:404});
  const text=url.endsWith("/services")?"We install rooftop solar panels. Fixture Energy Private Limited":
    "Fixture Energy Private Limited · Hyderabad 500001 <a href='/services'>Installation</a>";
  return new Response(text,{headers:{"content-type":"text/html"}});
};
test("extract a single business domain without storing the mailbox",()=>{
  assert.equal(c.businessDomain,host);
  assert.doesNotMatch(JSON.stringify(c),/private@/);
  for(const row of ["a@gmail.com","a@yahoo.co.in","a@b.in b@c.in","a@internal.local","b@127.0.0.1"])
    assert.equal(directoryDomain(row),undefined);
});
test("discovery confines downloads to public addresses and same-site information pages",()=>{
  for(const address of ["0.0.0.0","127.0.0.1","10.1.2.3","169.254.169.254","172.16.1.1","192.168.1.1","::1","100.64.1.1"])
    assert.equal(publicAddress(address),false);
  assert.equal(publicAddress("8.8.8.8"),true);
  const links=["/contact-us","https://elsewhere.in/services","/delete","/about?a=b","/about","/about"];
  assert.deepEqual(infoLinks(links.map(h=>'<a href="'+h+'">x</a>').join(""),"https://fixture-energy.in/"),
    ["https://fixture-energy.in/contact-us","https://fixture-energy.in/about"]);
});
test("discovery follows service links, records matching PIN and leaves approval pending",async()=>{
  const result=await discover(c,[host],Date.now()+5000,get,0);
  assert.equal(result?.pages.length,2);
  assert.equal(result?.source,"https://fixture-energy.in/services");
  const row=evaluate(c,undefined,result);
  assert.equal(row.same,true);
  assert.equal(row.total,100);
  assert.equal(row.proposed,true);
  assert.equal(evaluate({...c,businessDomain:"other.in"},undefined,result).proposed,false);
  const split=structuredClone(result!);
  split.pages[0].source="https://different.in/";
  assert.equal(evaluate(c,undefined,split).proposed,false);
  assert.equal(row.approved,false);
});
test("a different company or unmatched web search result cannot borrow evidence",async()=>{
  const until=Date.now()+5000;
  assert.equal(await discover({...c,name:"Fixture Energy Systems Pvt Ltd"},[host],until,get,0),undefined);
  assert.equal(await discover({...c,businessDomain:undefined,directoryPin:"500002"},[host],until,get,0),undefined);
  assert.equal(await discover({...c,businessDomain:undefined},[host],until,get,0).then(r=>r?.discovery),"Web search");
});
test("robots restrictions stop discovery before the homepage",async()=>{
  const calls:string[]=[];
  await discover(c,[host],Date.now()+5000,async url=>{calls.push(url);return new Response("User-agent: *\nDisallow: /")},0);
  assert.deepEqual(calls,["https://fixture-energy.in/robots.txt"]);
});
test("search sends only supplier name and district and drops third party listings",async()=>{
  const hosts=await searchHosts(c,"fixture",async url=>{
    assert.doesNotMatch(String(url),/TSRE|500001|@|fixture-energy.in/);
    return Response.json({web:{results:[{url:"https://www.indiamart.com/company"},{url:"https://fixture-energy.in/profile"}]}});
  });
  assert.deepEqual(hosts,[host]);
});
test("default checks are saved, reused and preserved during a refresh outage",async t=>{
  const folder=await mkdtemp(join(tmpdir(),"discovery-"));
  t.after(()=>rm(folder,{recursive:true}));
  const tools={find:(row:typeof c,hosts:string[],deadline:number)=>discover(row,hosts,deadline,get,0),key:"",search:searchHosts,folder};
  const first=await enrich([c],query,new Map(),false,tools);
  assert.equal(first.checks.size,1);
  assert.equal((await enrich([c],query,first.checks,false,tools)).steps.length,0);
  const next=await enrich([c],query,first.checks,true,{...tools,find:async()=>undefined});
  assert.deepEqual(next.checks,first.checks);
  assert.doesNotMatch(await readFile(join(folder,"checks.json"),"utf8"),/private@|We install/);
});
test("validates plot, locality, district and GSTIN against government doc address",async()=>{
  const gov=parseDirectory([{page:1,text:"TSRE180999\nKakatiya Solar Works\nPlot No. 42, Hanamkonda, Warangal - 506001\nhello@kakatiyasolar.in"}]).candidates[0];
  const res=await discover(gov,["kakatiyasolar.in"],Date.now()+5000,async url=>{
    if(url.endsWith("/robots.txt"))return new Response(null,{status:404});
    return new Response("Kakatiya Solar Works · Plot 42, Hanamkonda, Warangal 506001 · GSTIN 36ABCDE1234F1Z5 · We install rooftop solar panels",{headers:{"content-type":"text/html"}});
  },0,"directory");
  assert.equal(res?.addressMatch,"exact");
  assert.ok(res?.pages[0].signals.includes("PIN matches"));
  assert.ok(res?.pages[0].signals.includes("Plot matches"));
  assert.ok(res?.pages[0].signals.includes("GSTIN published"));
});
test("supports free Serper and Tavily search providers while dropping directories", async () => {
  const serperHosts = await searchHosts(c, { provider: "serper", key: "k" }, async url => {
    assert.equal(String(url), "https://google.serper.dev/search");
    return Response.json({ organic: [{ link: "https://www.justdial.com/x" }, { link: "https://fixture-energy.in/" }] });
  });
  assert.deepEqual(serperHosts, [host]);

  const tavilyHosts = await searchHosts(c, { provider: "tavily", key: "k" }, async url => {
    assert.equal(String(url), "https://api.tavily.com/search");
    return Response.json({ results: [{ url: "https://fixture-energy.in/about" }] });
  });
  assert.deepEqual(tavilyHosts, [host]);
});

test("search provider outages use backups within the shared query cap and keep keys out of logs",async t=>{
  const folder=await mkdtemp(join(tmpdir(),"discovery-"));
  t.after(()=>rm(folder,{recursive:true}));
  const calls:string[]=[];
  const budget={queries:10,deadline:Date.now()+5000,used:new Set<string>()};
  const result=await enrich([{...c,businessDomain:undefined}],query,new Map(),false,{
    key:{provider:"serper",key:"primary-secret"},backups:[{provider:"tavily",key:"secondary-secret"},{provider:"brave",key:"third-secret"}],
    search:async(_,cfg)=>{if(typeof cfg==="string")throw Error();calls.push(cfg.provider);throw Error(cfg.key)},
    find:async()=>undefined,folder},budget);
  assert.deepEqual(calls,["serper","tavily"]);
  assert.equal(budget.queries,12);
  assert.doesNotMatch(JSON.stringify(result.steps),/secret/);
});
