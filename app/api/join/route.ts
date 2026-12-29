import {problem} from "../../../modules/platform/errors";
import {authorize} from "../../../modules/platform/access";
import {respond} from "../../../modules/campaign/store";
export async function POST(req:Request){
  const actor=await authorize(req,true);
  if(!actor)return Response.json({error:"Sign in again to continue."},{status:403});
  const {token,event,district,skill,consent}=await req.json().catch(()=>null)??{};
  try{
    await respond(token,event,district,skill,consent);
    return Response.json({ok:true});
  }catch(error){
    const reason=error instanceof Error?error.message:"";
    if(reason==="Inactive invitation")return Response.json({error:"This link is no longer active. Request a new invitation."},{status:410});
    if(reason==="Inactive invitation already answered")return Response.json({error:"A final response is already recorded. Reload to see it."},{status:409});
    if(reason==="Consent, district and skill required")return Response.json({error:"Choose a district and skill and confirm consent to join."},{status:422});
    if(reason==="Invalid event")return Response.json({error:"Choose a valid response."},{status:400});
    return problem(error);
  }
}
