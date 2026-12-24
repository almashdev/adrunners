import { STREET_TAG } from './home-copy'

// The street under the hero: a runner walks past eight doors and a hanger drops onto each knob in turn while the counter
// goes up, then the street resets. Pure CSS (no script) and decorative, so it is hidden from screen readers. It rests on
// the finished street with reduced motion and the Pause animations control.
const HOUSES = [
  { w: '#1d2b37', r: '#2e4252', d: '#2b92d9' }, { w: '#26313a', r: '#3b4a56', d: '#c9502f' }, { w: '#1b2933', r: '#2b3d4b', d: '#f5f3ee' }, { w: '#2a3640', r: '#40505d', d: '#2f8f4e' },
  { w: '#1e2c38', r: '#304555', d: '#e0a63a' }, { w: '#28333c', r: '#3e4d59', d: '#2b92d9' }, { w: '#1c2a35', r: '#2d404f', d: '#a93f55' }, { w: '#25313b', r: '#3a4a57', d: '#f5f3ee' },
]
const COUNT = HOUSES.length

export function HeroStreet() {
  return (
    <div className="hs" aria-hidden="true">
      <div className="hs__row">
        {HOUSES.map((h, i) => (
          <svg key={i} viewBox="0 0 120 112" className="hs__house" style={{ ['--k' as string]: i }}>
            <path d={i % 2 ? 'M6 50 60 12l54 38z' : 'M4 48 34 18h52l30 30z'} fill={h.r} />
            {i % 3 === 0 && <rect x="84" y="14" width="10" height="20" fill={h.r} />}
            <rect x="12" y="48" width="96" height="64" fill={h.w} />
            <rect x={i % 2 ? 20 : 72} y="60" width="28" height="22" rx="1.5" fill="#ffdf9a" opacity={i % 4 === 2 ? 0.25 : 0.85} /><path d={`M${i % 2 ? 34 : 86} 60v22M${i % 2 ? 20 : 72} 71h28`} stroke={h.w} strokeWidth="2" />
            <rect x={i % 2 ? 66 : 30} y="64" width="26" height="48" rx="1.5" fill={h.d} /><rect x={i % 2 ? 70 : 34} y="68" width="18" height="12" rx="1" fill="#000" opacity="0.16" />
            <circle cx={i % 2 ? 87 : 51} cy="90" r="1.8" fill="#fff" />
            <g className="hs__hanger"><rect x={i % 2 ? 83 : 47} y="88" width="8.5" height="17" rx="1.5" fill="#fff" stroke="#0d0d0d" strokeWidth="0.8" /><rect x={i % 2 ? 83 : 47} y="94" width="8.5" height="6" fill="#2b92d9" /><circle cx={i % 2 ? 87.2 : 51.2} cy="90.8" r="1.5" fill="#0d0d0d" /></g>
          </svg>
        ))}
        <div className="hs__walk"><svg viewBox="0 0 34 60" className="hs__runner">
          <g className="hs__leg hs__leg--b"><path d="M16 36 12 55h6" fill="none" stroke="#7d8b97" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></g>
          <g className="hs__leg"><path d="M16 36 20 55h6" fill="none" stroke="#c4ced6" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></g>
          <rect x="9" y="16" width="14" height="23" rx="6" fill="#2b92d9" /><path d="M12 18 22 32" stroke="#0d0d0d" strokeWidth="2" /><rect x="3" y="26" width="12" height="13" rx="2" fill="#f5f3ee" />
          <path d="M19 21 28 29" stroke="#f0c9a4" strokeWidth="4" strokeLinecap="round" /><rect x="26" y="24" width="4.5" height="10" rx="1" fill="#fff" /><circle cx="17" cy="9" r="6" fill="#f0c9a4" /><path d="M10.500 8a6.500 6.500 0 0 1 13 0h3v2z" fill="#125c8c" />
        </svg></div>
      </div>
      <div className="hs__ground" />
      <p className="hs__tag"><span className="hs__count"><span className="hs__digits">{Array.from({ length: COUNT + 1 }, (_, n) => <b key={n}>{n}</b>)}</span></span> of {COUNT} doors on this street done <i /> <span className="hs__more">{STREET_TAG}</span></p>
    </div>
  )
}
