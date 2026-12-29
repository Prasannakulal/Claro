import {Brand} from "../UI";
import {headers} from "next/headers";
import {local} from "../../modules/platform/config";
export default async function Login({searchParams}:{searchParams:Promise<{failed?:string}>}){
  const preview=local((await headers()).get("host"));
  const ready=process.env.APP_ORIGIN&&process.env.SUPABASE_PUBLISHABLE_KEY&&process.env.SUPABASE_SECRET_KEY&&process.env.SUPABASE_URL&&process.env.REVIEWER_IDS;
  return <main className="join"><Brand/><h1>Reviewer sign in</h1>
    {!preview&&!ready?<p>Reviewer access is awaiting server configuration.</p>:
    <form className="signup" method="post" action="/api/session">
      {(await searchParams).failed&&<p role="alert">Unable to sign in. Check your reviewer account and try again.</p>}
      {preview&&<p>Local preview mode · Demo credentials: <code>reviewer@claro.local</code> / <code>claro-preview</code></p>}
      <label>Email<input type="email" name="email" autoComplete="username" required defaultValue={preview?"reviewer@claro.local":undefined}/></label>
      <label>Password<input type="password" name="password" autoComplete="current-password" required defaultValue={preview?"claro-preview":undefined}/></label>
      <button>Sign in</button>
      {preview&&<a href="/">Return to local preview</a>}
    </form>}</main>
}
