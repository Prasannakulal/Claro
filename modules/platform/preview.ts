import {randomBytes} from "node:crypto";

// Shared across development route bundles, discarded on server restart.
const globalSessions=globalThis as typeof globalThis & {claroSessions?:Map<string,number>};
const sessions=globalSessions.claroSessions??=new Map<string,number>();
export function startSession(){
  for(const [key,until] of sessions)if(until<=Date.now())sessions.delete(key);
  const token=randomBytes(32).toString("hex");
  sessions.set(token,Date.now()+3600000);
  return token;
}
export function activeSession(token?:string){
  return !!token && (sessions.get(token)??0)>Date.now();
}
export function endSession(token?:string){
  if(token)sessions.delete(token);
}
