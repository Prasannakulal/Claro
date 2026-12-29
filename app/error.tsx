"use client";
export default function ErrorPage({retry}:{retry:()=>void}){
  return <main className="join"><h1>We couldn’t load this page</h1>
    <p>Check your connection. If you just saved a change, check its status before submitting again.</p>
    <button onClick={()=>retry()}>Try again</button> <a href="/">Return to Scout</a></main>;
}
