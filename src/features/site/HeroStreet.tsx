import { STREET_TAG } from './home-copy'
// The home hero's picture: a street of doors, and a blue door hanger drops onto each knob in turn, then the street
// resets and does it again. Pure CSS (no script), decorative (hidden from screen readers), a fixed box so nothing shifts,
// transform and opacity only. Stops with reduced motion and the Pause animations control.
const DOORS = [0, 1, 2, 3, 4, 5];

export function HeroStreet() {
  return (
    <div className="hs" aria-hidden="true">
      <div className="hs__houses">
        {DOORS.map((i) => (
          <div key={i} className="hs__house" style={{ ['--k' as string]: i }}>
            <span className="hs__roof" />
            <span className="hs__door"><i className="hs__knob" /><b className="hs__hanger"><u /></b></span>
          </div>
        ))}
      </div>
      <p className="hs__tag"><span /> {STREET_TAG}</p>
    </div>
  )
}
