import {local} from "../modules/platform/config";
import {headers} from "next/headers";
export default async function Signout(){
  if(local((await headers()).get("host")))return <div className="profile">Reviewer</div>;
  return <form method="post" action="/api/session" style={{margin:0}}><button className="secondary" name="logout" value="yes">Sign out</button></form>
}
