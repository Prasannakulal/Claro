import {respond} from "../../../modules/campaign/store";
export async function POST(req:Request){
  const origin=req.headers.get("origin");
  if(!origin||!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)||new URL(origin).host!==req.headers.get("host")||
    !req.headers.get("content-type")?.startsWith("application/json"))return new Response(null,{status:403});
  const {token,event,district,skill,consent}=await req.json().catch(()=>null)??{};
  try{
    await respond(token,event,district,skill,consent);
    return Response.json({ok:true});
  }catch{return Response.json({error:"Check your selection or reload to check this invitation."},{status:422})}
}
