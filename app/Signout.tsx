export default function Signout(){
  return <form method="post" action="/api/session" style={{margin:0}}><button className="secondary" name="logout" value="yes">Sign out</button></form>
}
