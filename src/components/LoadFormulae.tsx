import { ChevronDown } from "lucide-react"
import { createElement as el, type ReactNode } from "react"
import { type frameEstimates, type frameLoads, joistEndReference } from "../design/frameLoads.ts"
import type { Model } from "../design/workbench.ts"
import shared from "../styles/shared.module.css"
import s from "./LoadFormulae.module.css"

// Native MathML keeps fractions and subscripts selectable and accessible.
const row = (...terms: ReactNode[]) => el("mrow", null, ...terms)
const equation = (...terms: ReactNode[]) => el("math", { display: "block" }, ...terms)
const n = (value: number | string) => el("mn", null, value)
const v = (symbol: string) => el("mi", null, symbol)
const op = (symbol: string) => el("mo", null, symbol)
const sub = (symbol: string, index: string) => el("msub", null, v(symbol), el("mtext", null, index))
const square = (symbol: string) => el("msup", null, v(symbol), n(2))
const frac = (a: ReactNode, b: ReactNode) => el("mfrac", null, a, b)
const unit = (text: string) => el("mtext", null, ` ${text}`)
const eq = op("="),
  times = op("×"),
  plus = op("+"),
  approx = op("≈")

type Props = {
  model: Model
  loads: ReturnType<typeof frameLoads>
  estimates: ReturnType<typeof frameEstimates>
  payload: number
}

export function LoadFormulae({ model, loads, estimates, payload }: Props) {
  const { t, w, fd, top } = model.layout
  const [length, depth] = model.size
  const clear = fd - 2 * t
  const section = (t * w * w) / 6
  const moment = Math.max(...loads.rails.map((r) => r.moment))
  const shear = Math.max(loads.joint, ...loads.rails.map((r) => r.peakShear))
  const stress = (value: number) => row(approx, n(value.toFixed(3)), unit("MPa"))
  const force = (value: number) => row(approx, n(Math.round(value)), unit("N"))
  const share = (loads.widestStrip * clear) / (length * depth)
  return (
    <details className={shared.breakdown}>
      <summary>
        How the five payload estimates are calculated
        <ChevronDown />
      </summary>
      <div className={s.formulae}>
        <p>
          These equations use your {payload} kg payload and the current frame dimensions. Forces are
          shown to the nearest newton. The solver uses unrounded values.
        </p>
        <h4>1. Joist end connection</h4>
        <p>
          Each of the {top.length} joists carries a strip of worktop extending halfway to its
          neighbours or to the worktop edge. The widest strip covers this fraction of the full
          worktop area between the rails.
        </p>
        {equation(
          v("a"),
          eq,
          frac(
            row(n(loads.widestStrip.toFixed(1)), times, n(clear)),
            row(n(length), times, n(depth)),
          ),
          approx,
          n((share * 100).toFixed(2)),
          unit("%"),
        )}
        <p>
          Each end takes half the strip load plus half the joist weight. P is the payload in kg, g
          is 9.81 m/s², and the worktop and one joist weigh {model.deckMass.toFixed(2)} kg and{" "}
          {model.joistMass.toFixed(2)} kg respectively.
        </p>
        {equation(
          v("F"),
          eq,
          frac(v("g"), n(2)),
          op("["),
          v("a"),
          op("("),
          v("P"),
          plus,
          sub("m", "top"),
          op(")"),
          plus,
          sub("m", "joist"),
          op("]"),
          force(loads.joint),
        )}
        <p>Assumed characteristic resistance per joist end, including the end-grain adjustment.</p>
        {equation(sub("R", "joint"), eq, n(joistEndReference), unit("N"))}
        <h4>2. Rail bending</h4>
        <p>
          The upright timber section has thickness t of {t} mm and height h of {w} mm. Its section
          modulus is shared by rails and joists.
        </p>
        {equation(
          v("Z"),
          eq,
          frac(row(v("t"), square("h")), n(6)),
          approx,
          n(section.toFixed(1)),
          unit("mm³"),
        )}
        <p>
          Each rail carries the joist end forces at their actual positions plus its own weight and
          the remaining worktop load. The three-moment equation accounts for continuity over the
          legs. The largest absolute bending moment along either rail is{" "}
          {Math.round(moment).toLocaleString("en-AU")} N·mm.
        </p>
        {equation(sub("σ", "rail"), eq, frac(sub("M", "max"), v("Z")), stress(loads.peakStress))}
        <h4>3. Joist bending</h4>
        <p>
          The joist spans L = {clear} mm between rail faces. Its uniform load totals twice the end
          reaction F. The maximum moment occurs halfway across.
        </p>
        {equation(
          sub("M", "joist"),
          eq,
          frac(row(n(2), v("F"), v("L")), n(8)),
          eq,
          frac(row(v("F"), v("L")), n(4)),
        )}
        {equation(
          sub("σ", "joist"),
          eq,
          frac(sub("M", "joist"), v("Z")),
          stress(loads.joistStress),
        )}
        <h4>4. Beam shear</h4>
        <p>
          The highest shear force V across the rails and joists is {Math.round(shear)} N. For a
          rectangular section the peak shear stress is 1.5 times the average.
        </p>
        {equation(
          v("τ"),
          eq,
          frac(row(n(3), v("V")), row(n(2), v("t"), v("h"))),
          stress(loads.shearStress),
        )}
        <h4>5. Rail seat bearing</h4>
        <p>
          The most heavily loaded seat carries {Math.round(loads.seat)} N. The model assumes full
          contact over a {t} × {t} mm rebate.
        </p>
        {equation(sub("σ", "seat"), eq, frac(sub("F", "seat"), square("t")), stress(loads.bearing))}
        <h4>From forces and stresses to payloads</h4>
        <p>
          For each row the solver increases the payload until demand reaches the characteristic
          limit R. G is the effect of self-weight and Q(P) is the effect of payload at the same
          location. The working estimate applies separate load, resistance and duration factors.
        </p>
        {equation(v("G"), plus, v("Q"), op("("), v("P"), op(")"), eq, v("R"))}
        {equation(
          n(1.2),
          v("G"),
          plus,
          n(1.5),
          v("Q"),
          op("("),
          v("P"),
          op(")"),
          eq,
          n(0.7),
          times,
          n(0.57),
          v("R"),
        )}
        <p>
          For example, the most loaded joist end carries {Math.round(estimates.deadJoint)} N from
          self-weight alone. Each additional kilogram adds k = {((9.81 * share) / 2).toFixed(4)}{" "}
          N/kg at that end.
        </p>
        {equation(sub("P", "failure"), eq, frac(row(sub("R", "joint"), op("−"), v("G")), v("k")))}
        {equation(
          sub("P", "working"),
          eq,
          frac(row(n(0.399), sub("R", "joint"), op("−"), n(1.2), v("G")), row(n(1.5), v("k"))),
        )}
        <p>
          The solver recalculates all spans and seats at each trial payload because the governing
          location can change. The table rounds payloads down to whole kilograms.
        </p>
      </div>
    </details>
  )
}
