import {startSession,endSession} from "../../../modules/platform/preview";
import {NextResponse} from "next/server";
import {cookies} from "next/headers";
import {local,project,reviewer,validOrigin} from "../../../modules/platform/config";

export async function POST(req:Request){
  if(!validOrigin(req.headers)||!req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))
    return new Response(null,{status:403});
  const form=await req.formData().catch(()=>null);
  if(!form)return new Response(null,{status:400});
  const url=(path:string)=>new URL(path,req.headers.get("origin")!);
  const isLocal=local(req.headers.get("host"));
  if(form.get("logout")==="yes"){
    if(isLocal)endSession((await cookies()).get("claro_preview")?.value);
    const token=(await cookies()).get("__Host-claro")?.value;
    const key=process.env.SUPABASE_PUBLISHABLE_KEY;
    if(!isLocal && token && key)await fetch(project()+"/auth/v1/logout?scope=local",{method:"POST",redirect:"error",
      signal:AbortSignal.timeout(5000),headers:{apikey:key,Authorization:"Bearer "+token}}).catch(()=>{});
    const res=NextResponse.redirect(url("/login"),303);
    res.cookies.set("__Host-claro","",{maxAge:0,secure:true,httpOnly:true,sameSite:"lax",path:"/"});
    res.cookies.set("claro_preview","",{maxAge:0,httpOnly:true,sameSite:"lax",path:"/"});
    return res;
  }
  const email=form.get("email"),password=form.get("password");
  const denied=()=>NextResponse.redirect(url("/login?failed=1"),303);
  if(typeof email!=="string"||typeof password!=="string"||email.length>320||password.length>1024)return denied();
  if(isLocal){
    const expectedEmail=process.env.LOCAL_LOGIN_EMAIL||"reviewer@claro.local";
    const expectedPass=process.env.LOCAL_LOGIN_PASSWORD||"claro-preview";
    if(email.trim().toLowerCase()!==expectedEmail.toLowerCase()||password!==expectedPass)return denied();
    const res=NextResponse.redirect(url("/"),303);
    res.cookies.set("claro_preview",startSession(),{httpOnly:true,sameSite:"lax",path:"/",maxAge:3600});
    return res;
  }
  const key=process.env.SUPABASE_PUBLISHABLE_KEY;
  if(!key)return denied();
  try{
    const r=await fetch(project()+"/auth/v1/token?grant_type=password",{method:"POST",redirect:"error",
      headers:{apikey:key,"Content-Type":"application/json"},signal:AbortSignal.timeout(10000),
      body:JSON.stringify({email,password}),cache:"no-store"});
    if(!r.ok)return denied();
    const {access_token,expires_in}=await r.json();
    if(!await reviewer(access_token))return denied();
    const res=NextResponse.redirect(url("/"),303);
    res.cookies.set("__Host-claro",access_token,{secure:true,httpOnly:true,sameSite:"lax",path:"/",maxAge:Math.min(3600,expires_in||3600)});
    return res;
  }catch{return denied()}
}
