// A rooftop array and a courtyard, drawn in elevation.
export default function Solar(){
  return <svg className="solar" viewBox="0 0 510 215" aria-hidden="true" fill="none">
    <defs>
      <linearGradient id="windows" x2="0" y2="1">
        <stop stopColor="#242424"/><stop offset=".53" stopColor="#808080"/><stop offset="1" stopColor="#343434"/>
      </linearGradient>
      <linearGradient id="edge" x2="0" y2="1"><stop stopColor="#929292"/><stop offset="1" stopColor="#eee"/></linearGradient>
      <pattern id="glass" width="36" height="44" patternUnits="userSpaceOnUse">
        <rect width="36" height="44" fill="url(#windows)"/>
        <path fill="#fff" opacity=".12" d="M0 0h22L0 34z"/>
        <path d="M1 0v44M18 0v44M0 24h36" stroke="#151515" strokeWidth="1.4"/>
        <path d="M2 0v44" stroke="#ccc"/>
      </pattern>
      <pattern id="slats" width="5" height="6" patternUnits="userSpaceOnUse">
        <rect width="5" height="6" fill="#242424"/><rect width="2.5" height="6" fill="#878787"/>
      </pattern>
      <pattern id="cells" width="13" height="9" patternUnits="userSpaceOnUse">
        <rect width="13" height="9" fill="#222" stroke="#fff" strokeWidth=".7"/>
        <path d="M4 0v9m5-9v9" stroke="#777" strokeWidth=".4"/>
      </pattern>
      <g id="floor">
        <rect width="224" height="44" fill="url(#glass)"/>
        <rect width="224" height="8" fill="url(#edge)" opacity=".7"/>
        <path d="M0 0v44m73-44v44m77-44v44m74-44v44" stroke="#eee" strokeWidth="6"/>
        <path d="M-5 29h234M-5 38h234" stroke="#111" strokeWidth="1"/>
        <rect x="-6" y="39" width="236" height="5" fill="#e1e1e1"/>
        <path d="M-6 39h236" stroke="#fff" strokeWidth="2"/>
      </g>
      <g id="array">
        <path d="M3 31h65M14 18v14m42-14v14M5 31l19-16m41 16L45 15" stroke="#3a3a3a" strokeWidth="1.7"/>
        <g transform="translate(9 0) skewX(-18)">
          <rect width="65" height="27" fill="url(#cells)" stroke="#eee" strokeWidth="1.2"/>
          <path d="M0 28h65" stroke="#111" strokeWidth="1.4"/>
        </g>
      </g>
      <g id="tree">
        <path d="M23 55V19m0 19L11 26m12 6 9-13" stroke="#333" strokeWidth="2"/>
        {Array.from({length:36},(_,i)=><circle key={i} cx={23+Math.sin(i*2.4)*Math.sqrt(i)*3.1} cy={14+Math.cos(i*2.4)*Math.sqrt(i)*3.7} r={4+i%4} fill={["#aaa","#ddd","#555","#888","#bbb"][i%5]}/>)}
      </g>
    </defs>
    <circle cx="351" cy="94" r="79" fill="var(--red)"/>
    <path d="M12 212h488" stroke="#999"/>
    <g transform="translate(55 126)"><use href="#floor"/><use href="#floor" y="44"/><rect width="34" height="88" x="94" fill="url(#slats)"/></g>
    <g transform="translate(306 126) scale(.7 1)"><use href="#floor"/><use href="#floor" y="44"/></g>
    <path d="M49 123h410" stroke="#cdcdcd" strokeWidth="6"/>
    <g transform="translate(164 82)"><use href="#floor"/><use href="#floor" y="44"/><use href="#floor" y="88"/>
      <rect width="41" height="132" x="36" fill="url(#slats)"/>
      <path d="M-6 0h236M-6 44h236M-6 88h236" stroke="#ddd" strokeWidth="6"/>
      <path d="M-6-3h236M-6 41h236M-6 85h236" stroke="white" strokeWidth="2"/>
    </g>
    <use href="#array" x="166" y="47"/><use href="#array" x="240" y="47"/><use href="#array" x="314" y="47"/>
    <use href="#array" x="71" y="88"/><use href="#array" x="393" y="88"/>
    <use href="#tree" x="16" y="159"/><use href="#tree" x="65" y="160"/><use href="#tree" x="411" y="158"/><use href="#tree" x="447" y="159"/>
  </svg>;
}
