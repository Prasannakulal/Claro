import {resolve4} from "node:dns/promises";
import {get} from "node:https";
import {isIPv4} from "node:net";
import {businessHost} from "./domains.ts";

export function publicAddress(ip:string){
  if(!isIPv4(ip))return false;
  const [a,b,c]=ip.split(".").map(Number);
  return !(a===0||a===10||a===127||a>=224||
    a===100&&b>=64&&b<=127||a===169&&b===254||a===172&&b>=16&&b<=31||
    a===192&&(b===168||b===0||b===88&&c===99)||
    a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113);
}

// Pin the validated IPv4 address to the connection. Preserve the DNS name for TLS.
// No cookies, redirect following, proxy credentials or model-supplied paths.
export async function publicGet(link:string,signal:AbortSignal){
  const url=new URL(link);
  // The fixed government catalogue is a directory, never a candidate business host.
  const directoryPage=url.hostname==="pmsuryaghar.gov.in" && ["/robots.txt","/"].includes(url.pathname);
  if((!directoryPage&&!businessHost(url.hostname))||url.protocol!=="https:"||url.port||url.username||url.password)
    throw Error("Invalid public website");
  signal.throwIfAborted();
  const addresses=await new Promise<string[]>((resolve,reject)=>{
    const cancel=()=>reject(Error("Lookup timed out"));
    signal.addEventListener("abort",cancel,{once:true});
    resolve4(url.hostname).then(resolve,reject).finally(()=>signal.removeEventListener("abort",cancel));
  });
  if(!addresses.length||!addresses.every(publicAddress))throw Error("Website unavailable");
  return new Promise<Response>((resolve,reject)=>{
    const request=get({hostname:addresses[0],servername:url.hostname,port:443,agent:false,signal,
      headers:{Host:url.hostname,"User-Agent":"SupplierResearchBot/1.0","Accept-Encoding":"identity"},
      path:url.pathname},res=>{
      const status=res.statusCode??500;
      if(status!==200){res.destroy();resolve(new Response(null,{status}));return}
      const limit=url.pathname==="/robots.txt"?256000:2000000;
      const parts:Buffer[]=[];
      let size=0;
      res.on("error",reject);
      res.on("data",(chunk:Buffer)=>{
        size+=chunk.length;
        if(size>limit){res.destroy();reject(Error("Page too large"));return}
        parts.push(chunk);
      });
      res.on("end",()=>resolve(new Response(Buffer.concat(parts),{headers:{"content-type":res.headers["content-type"]??""}})));
    });
    request.on("error",reject);
  });
}
