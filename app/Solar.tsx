// Draw the panel grid in local coordinates so the artwork scales with the card.
export default function Solar(){
  return <svg className="solar" viewBox="0 0 400 180" fill="none" aria-hidden="true">
    <defs><pattern id="grid" width="23" height="17" patternUnits="userSpaceOnUse">
      <rect width="23" height="17" fill="#242428" stroke="#fff" strokeWidth="1.3"/>
      <path d="M7 0v17m8-17v17" stroke="#59595d" strokeWidth=".55"/>
    </pattern></defs>
    <circle cx="266" cy="84" r="64" fill="#ed2638"/>
    {Array.from({length:12},(_,i)=><path key={i} d={`M4 ${120+i*6} Q100 ${67+i*6} 204 ${116+i*6} T405 ${75+i*7}`} stroke="#dedee1"/>)}
    <g stroke="#242428" strokeWidth="2" strokeLinejoin="round">
    {[0,1,2].map(i=><g key={i} transform={`translate(${107+i*101} ${83-i*9}) skewY(-5) scale(1 .82)`}>
      <path d="M39 78v36m7-36v36m-7-28-38 25m45-25 40 23" strokeWidth="3"/>
      <g transform="skewX(-29)"><path d="M0 0h92l4 5v68H4l-4-5Z" fill="white"/><rect width="92" height="68" fill="url(#grid)" stroke="white"/></g>
    </g>)}</g>
  </svg>
}
