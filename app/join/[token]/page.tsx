import {Brand} from "../../UI";
import {loadCampaign} from "../../../modules/campaign/store";
import {findInvite,leaderboard} from "../../../modules/onboarding/testers";
import {message,titles} from "../../../modules/campaign/rules";
import Signup from "./Signup";
import {notFound} from "next/navigation";
export const dynamic="force-dynamic";
export const metadata={referrer:"no-referrer" as const,robots:{index:false,follow:false}};
export default async function Join({params}:{params:Promise<{token:string}>}){
  const {token}=await params;
  const state=await loadCampaign([]);
  const invite=findInvite(state,token);
  if(!invite)return notFound();
  const s=invite.segment;
  return <main className="join"><Brand/><small>Test invitation</small>
    {invite.status==="Ignored"?<h1>You’ve opted out.</h1>:invite.signup?<><h1>Welcome to the test network</h1>
      <p>Your alias is Member {(state.invites?.indexOf(invite)??0)+1}.</p><h3>{invite.signup.district} leaderboard</h3><p>Everyone who joins earns 10 demo points. Equal scores share a rank.</p>
      {leaderboard(state,invite.signup.district).map(m=><article key={m.alias} className="evidence"><strong>{m.alias} · {m.points} points</strong><div>{m.benefit}</div></article>)}
      <p>Withdrawing deletes your district and skill and removes your leaderboard entry. This link will be marked opted out.</p>
      <Signup token={token} joined/></>:
      <><h1>{titles[s]}</h1><p>{message(s,state.draft[s],false,false)}</p>
      <p lang="te">{message(s,state.draft[s],true,false)}</p>
      <p>Use sample details. This exercise does not offer work or payment. The test ends when this campaign is replaced or rejected.</p>
      <Signup token={token}/></>}
  </main>;
}
