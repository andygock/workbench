import type { frameLoads } from "../design/frameLoads.ts"
import type { Model } from "../design/workbench.ts"
import { drawing, mark } from "./markout.ts"

/** Keep the panel and support diagrams aligned, including end overhangs. */
function projection({ fl, size }: Model) {
  const scale = Math.min(150 / fl, 170 / size[0])
  return { scale, left: 89 - (fl * scale) / 2 }
}

/** Show imposed load once in longitudinal elevation. The UDL intensity
 * integrates the panel pressure over its depth. N/mm equals kN/m. */
export function appliedView(model: Model, load: ReturnType<typeof frameLoads>["applied"]) {
  const d = drawing()
  const { scale, left } = projection(model)
  const length = load.kind === "point" ? model.size[0] : load.length
  const width = length * scale
  const start = 89 - width / 2
  const force = mark(load.force)
  const title =
    load.force === 0
      ? "No applied payload · self-weight only"
      : load.kind === "point"
        ? `Point load P = ${force} N · Joist ${load.joist} · ${mark(load.centre)} mm from left frame end`
        : `${load.panel} · Uniform load w = ${+(load.force / length).toPrecision(3)} kN/m · ${force} N total`
  d.label(89, 4, title)
  const y = load.force ? 17 : 8
  d.box(start, y, width, 1.4)
  if (load.force) {
    const ink = "#273841"
    const arrow = (x: number, weight: number) => {
      d.line(x, 7, x, y, ink, weight)
      for (const sign of [-1, 1]) d.line(x, y, x + sign * 1.1, y - 2, ink, weight)
    }
    if (load.kind === "point") arrow(left + load.centre * scale, 0.55)
    else {
      d.line(start, 7, start + width, 7, ink, 0.32)
      const intervals = Math.round(width / 10)
      for (let i = 0; i <= intervals; i++) arrow(start + (width * i) / intervals, 0.32)
    }
  }
  return { title, view: { elements: d.elements, height: y + 3 } }
}

type Rail = { reactions: number[] }

/** Project support centres at the rail scale. Short leg stubs leave room for
 * an independent force scale shared by both elevations, including uplift. */
export function reactionViews(model: Model, rails: Rail[]) {
  const {
    fl,
    layout: { frontStations, stations, t, w },
  } = model
  const [front, rear] = rails
  const same =
    frontStations.length === stations.length &&
    frontStations.every((x, i) => x === stations[i] && front.reactions[i] === rear.reactions[i])
  const peak = Math.max(...rails.flatMap((rail) => rail.reactions.map(Math.abs)))
  const { scale, left } = projection(model)
  const seat = 10 + w * scale + 5
  return (same ? [front] : rails).map(({ reactions }, side) => {
    const d = drawing()
    const offsets = side === 0 ? frontStations : stations
    const name = same ? "Front and rear · each rail" : side === 0 ? "Front rail" : "Rear rail"
    const centres = offsets.map((x) => left + (x + t / 2) * scale)
    const values = reactions.map((force) =>
      force !== 0 && Math.abs(force) < 1
        ? force < 0
          ? "↓ <1 N"
          : "<1 N"
        : `${Math.round(force)} N`,
    )
    d.box(left, 10, fl * scale, w * scale)
    for (const [i, x] of centres.entries()) {
      const previous = centres[i - 1]
      d.line(x, 5.5, x, 9)
      d.tick(x, 7)
      if (i) {
        d.line(previous, 7, x, 7)
        d.label((previous + x) / 2, 4.5, `${mark(offsets[i] - offsets[i - 1])} mm`)
      }
      d.box(x - (t * scale) / 2, seat - 5, t * scale, 5)
      const force = reactions[i]
      const colour = force < 0 ? "#901c14" : "#00675b"
      const length = peak ? (18 * Math.abs(force)) / peak : 0
      if (length) {
        const top = seat + 1
        const tip = force > 0 ? top : top + length
        const tail = force > 0 ? top + length : top
        const head = Math.min(2, length * 0.65)
        const weight = Math.abs(force) === peak ? 0.65 : 0.35
        d.line(x, tail, x, tip, colour, weight)
        for (const sign of [-1, 1])
          d.line(x, tip, x + sign * head * 0.55, tip + Math.sign(force) * head, colour, weight)
      }
      d.label(x, seat + 24, values[i], colour)
    }
    return {
      name,
      title: `${name}. Reactions from left to right, ${values.join(", ")}`,
      view: { elements: d.elements, height: seat + 27 },
    }
  })
}
