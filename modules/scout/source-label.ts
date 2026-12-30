export function sourceLabel(link:string){
  const url=URL.parse(link);
  if(!url)return "Source";
  if(url.hostname==="www.openstreetmap.org")return "OpenStreetMap listing";
  const page=url.hash.match(/^#page=(\d+)$/)?.[1];
  const publisher=url.hostname==="css.mahadiscom.in"?"MSEDCL":url.hostname==="tgredco.telangana.gov.in"?"TGREDCO":url.hostname;
  return publisher+(page?" · PDF page "+page:"");
}
