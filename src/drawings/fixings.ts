import type { Joint, Nail } from "../design/fasteners.ts"
import { drawing, mark } from "./markout.ts"

/** Longitudinal section through the shank with dimensions from the driving face. */
export function nailSection(nail: Nail) {
  const d = drawing()
  const scale = 120 / nail.length
  const seat = 25 + (nail.length - nail.embed) * scale
  d.box(25, 12, seat - 25, 16)
  // Clip long receiving members but keep short tip clearances to scale.
  const back = Math.min(164, seat + nail.receiver * scale)
  d.box(seat, 12, back - seat, 16)
  if (back === 164) d.label(back, 34, "…")
  d.line(25, 20, 145, 20, "#273841", 1)
  d.line(25, 17, 25, 23, "#273841", 1)
  for (const x of [25, seat, 145]) {
    d.line(x, 6, x, 11)
    d.tick(x, 8)
  }
  d.line(25, 8, 145, 8)
  d.label((25 + seat) / 2, 5, `${mark(nail.length - nail.embed)} mm face`)
  d.label((145 + seat) / 2, 5, `${mark(nail.embed)} mm penetration`)
  d.label(25, 34, "Head")
  d.label(145, 34, "Tip")
  return { elements: d.elements, height: 38 }
}

/** Running marks along a fixing row, using frame coordinates, never chained dimensions. */
export function fixingMarks(joint: Joint) {
  const d = drawing()
  const heads = joint.nails.map((n) => n.head)
  const spans = [0, 1, 2].map(
    (i) => Math.max(...heads.map((p) => p[i])) - Math.min(...heads.map((p) => p[i])),
  )
  const axis = spans.indexOf(Math.max(...spans))
  const values = heads.map((h) => h[axis])
  const min = Math.min(...values)
  const scale = 145 / (spans[axis] || 1)
  const spread = values.some((value, i) => i > 0 && (value - values[i - 1]) * scale < 4)
  d.box(8, 4, 162, 10)
  for (const [i, value] of values.entries()) {
    const x = values.length === 1 ? 89 : 16 + (value - min) * scale
    d.line(x - 1, 9, x + 1, 9, "#00675b", 0.4)
    d.line(x, 8, x, 10, "#00675b", 0.4)
    const target = spread ? 8 + (i * 162) / (values.length - 1) : x
    d.line(x, 11, x, 15)
    d.line(x, 15, target, 21)
    d.label(target + 1, 22, mark(value), "#00675b", true, "right")
  }
  d.label(
    89,
    39,
    `${["X · From left frame end", "Y · From front frame face", "Z · From floor"][axis]} (mm)`,
  )
  return { elements: d.elements, height: 42 }
}
