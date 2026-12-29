import {local} from "../modules/platform/config";
import {cookies,headers} from "next/headers";
export default async function Signout(){
  const isLocal=local((await headers()).get("host"));
  const previewSignedIn=isLocal && (await cookies()).get("claro_preview")?.value==="1";
  if(isLocal && !previewSignedIn)return <div className="profile">Reviewer</div>;
  return <form method="post" action="/api/session" style={{margin:0}}><button className="secondary" name="logout" value="yes">Sign out</button></form>
}
