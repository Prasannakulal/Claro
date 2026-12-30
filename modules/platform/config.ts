export function project(){
  const url=process.env.SUPABASE_URL?.replace(/\/$/,"");
  if(!url || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)) throw Error("Check SUPABASE_URL");
  return url;
}

// A file preview is opt-in when hosted credentials are present. Production never
// accepts a preview session or falls back to local storage during an outage.
export function filePreview(){
  return process.env.CLARO_LOCAL_PREVIEW==="1" && process.env.NODE_ENV!=="production" &&
    !process.env.VERCEL && !process.env.APP_ORIGIN;
}

export function local(host:string|null){
  return process.env.NODE_ENV==="development" && !process.env.VERCEL && !process.env.APP_ORIGIN &&
    (!process.env.SUPABASE_URL || filePreview()) && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host||"");
}

export function validOrigin(headers:Headers) {
  const host=headers.get("host"),origin=headers.get("origin");
  if(local(host))return origin==="http://"+host;
  return !!origin && origin.startsWith("https://") && origin===process.env.APP_ORIGIN && origin==="https://"+host;
}

export async function reviewer(token:string,send=fetch){
  const key=process.env.SUPABASE_PUBLISHABLE_KEY;
  const ids=(process.env.REVIEWER_IDS||"").split(",").map(x=>x.trim()).filter(Boolean);
  if(!token||!key||!ids.length)return null;
  try{
    const response=await send(project()+"/auth/v1/user",{headers:{apikey:key,Authorization:"Bearer "+token},
      cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
    if(!response.ok)return null;
    const user=await response.json();
    return user.email_confirmed_at && ids.includes(user.id)?String(user.id):null;
  }catch{return null}
}
