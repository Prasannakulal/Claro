// Retain only a business hostname, never a mailbox or a personal contact.
export function businessHost(raw:string){
  const host=raw.toLowerCase().replace(/^www\./,"");
  if(host.length>253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(host))return;
  if(/(^|\.)(gmail|gmaul|zohomail|gamil|gmai|gmial|googlemail|yahoo|ymail|rediffmail|outlook|live|hotmail|icloud|protonmail|mail|aol|msn|zoho|google|facebook|twitter|instagram|linkedin|youtube|justdial|indiamart|tradeindia|gov|nic)\./.test(host))return;
  if(/\.(local|internal|test|invalid|example|localhost|onion|arpa)$/.test(host))return;
  return host;
}

export function directoryDomain(row:string){
  const hosts=new Set([...row.matchAll(/@([a-z0-9.-]+\.[a-z]{2,})\b/gi)].map(m=>businessHost(m[1])).filter(Boolean));
  return hosts.size===1?[...hosts][0]:undefined;
}
