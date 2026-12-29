import Signout from "./Signout";
import {Brand,Icon} from "./UI";
const routes={Scout:"/",Analyst:"/analyst",Campaign:"/campaign",Evaluation:"/evaluation"};
export default function Header({active,run}:{active:keyof typeof routes;run?:string}){
  return <header><div className="bar">
    <a href="/" aria-label="Claro home"><Brand/></a>
    <nav aria-label="Workspace">{(Object.keys(routes) as (keyof typeof routes)[]).map(name=>
      <a key={name} aria-current={active===name?"page":undefined} href={routes[name]+(run&&(name==="Analyst"||name==="Campaign")?"?run="+run:"")}><Icon name={name}/>{name}</a>)}</nav>
    <Signout/>
  </div></header>
}
