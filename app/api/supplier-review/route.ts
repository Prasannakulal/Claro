import {problem} from "../../../modules/platform/errors";
import {authorize} from "../../../modules/platform/access";
import {review,latestChecks} from "../../../modules/scout/review";
import {saveDecision} from "../../../modules/analyst/store";
import {ReviewError} from "../../../modules/analyst/decisions";

export async function POST(req:Request){
  try{
    const actor=await authorize(req);
    if(!actor)return Response.json({error:"Sign in again to review suppliers."},{status:403});
    const input=await req.json().catch(()=>null);
    if(typeof input?.registration!=="string")throw new ReviewError("Choose a supplier.");
    const [directory,checks]=await Promise.all([review(),latestChecks()]);
    const row=directory.candidates.find(c=>c.registration===input.registration);
    if(!row)throw new ReviewError("Supplier unavailable. Refresh the directory.");
    await saveDecision(row,checks,input,actor);
    return Response.json({saved:true});
  }catch(error){
    if(error instanceof ReviewError)return Response.json({error:error.message},{status:error.message.includes("changed")?409:422});
    return problem(error);
  }
}
