import {activeSession} from "./preview";
import {cookies,headers} from "next/headers";
import {redirect} from "next/navigation";
import {local,reviewer,validOrigin} from "./config";

export async function requireReviewer(){
  if(local((await headers()).get("host"))){
    if(!activeSession((await cookies()).get("claro_preview")?.value))redirect("/login");
    return;
  }
  const token=(await cookies()).get("__Host-claro")?.value;
  if(!token||!await reviewer(token))redirect("/login");
}

export async function authorize(req:Request,inviteOnly=false){
  if(!validOrigin(req.headers)||!req.headers.get("content-type")?.startsWith("application/json"))return null;
  if(inviteOnly)return "invitation";
  if(local(req.headers.get("host")))return activeSession((await cookies()).get("claro_preview")?.value)?"local-preview":null;
  const token=(await cookies()).get("__Host-claro")?.value;
  return token?reviewer(token):null;
}
