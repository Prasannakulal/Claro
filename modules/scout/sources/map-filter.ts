// Match business terms, never substrings like Solaris or Solarium.
export const solarTerms="(^|[^a-zA-Z0-9])(solar|photovoltaics?|renewables?)([^a-zA-Z0-9]|$)";
const terms=new RegExp(solarTerms,"i");
export function relevantMapName(name:string){
  if(!terms.test(name)||/\b(club|tennis|school|hotel|garden|apartments?|gym|fitness|stadium|swimming|park|restaurant|resort|hospital|temple|college|playground|solar farm|solar power plant)\b/i.test(name))return false;
  if(/\b(street lights?|batter(?:y|ies)|lanterns?|water heaters?|manufacturer)\b/i.test(name)&&
    !/\b(epc|rooftop|install(?:er|ation)s?)\b/i.test(name))return false;
  return true;
}
