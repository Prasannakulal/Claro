import {authorize} from "../../../modules/platform/access";
import {respond} from "../../../modules/campaign/store";
export async function POST(req:Request){
  const actor=await authorize(req,true);
  if(!actor)return Response.json({error:"Sign in again to continue."},{status:403});
  const {token,event,district,skill,consent}=await req.json().catch(()=>null)??{};
  try{
    await respond(token,event,district,skill,consent);
    return Response.json({ok:true});
  }catch{return Response.json({error:"Check your selection or reload to check this invitation."},{status:422})}
}
