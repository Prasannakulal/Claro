"use client";
export default function GlobalError(){
  return <html lang="en"><body><main><h1>Unable to load the workspace</h1>
    <button onClick={()=>location.reload()}>Reload page</button></main></body></html>;
}
