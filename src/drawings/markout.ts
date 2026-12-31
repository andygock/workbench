import type { Model } from "../design/workbench.ts"

type Point = [number, number]
type Element =
  | { kind: "shape"; points: Point[] }
  | { kind: "line"; from: Point; to: Point; colour: string; weight?: number }
  | {
      kind: "label"
      at: Point
      value: string
      vertical: boolean
      colour: string
      align: "left" | "center" | "right"
    }
export type Drawing = { height: number; elements: Element[] }
const ink = "#273841",
  green = "#00675b",
  dim = "#647780"
export const mark = (n: number) => String(+n.toFixed(1))
export const datum =
  "All dimensions in mm. Face the front and measure from the left end of the frame, excluding worktop overhangs. Mark both rails from the same end."
export const spanNote = (m: Model) =>
  m.frontSpan !== m.pitch
    ? `Mark all rear legs as shown. Only fit the two end legs at the front, ${mark(m.frontSpan)} mm apart on centre.`
    : `The load calculation uses ${m.pitch.toFixed(1)} mm between leg centres. Measure each left edge from zero.`

/** Use paper millimetres for text and leaders, independently of the timber scale.
 * Both the browser SVG and the PDF consume the same drawing primitives. */
/** Shared drawing primitives in paper millimetres. */
export function drawing() {
  const elements: Element[] = []
  function label(
    x: number,
    y: number,
    value: string,
    colour = ink,
    vertical = false,
    align: "left" | "center" | "right" = "center",
  ) {
    elements.push({ kind: "label", value, at: [x, y], colour, vertical, align })
  }
  function line(x: number, y: number, x2: number, y2: number, colour = dim, weight?: number) {
    elements.push({ kind: "line", from: [x, y], to: [x2, y2], colour, weight })
  }
  function tick(x: number, y: number) {
    line(x - 1, y + 1, x + 1, y - 1)
  }
  function box(x: number, y: number, width: number, height: number) {
    elements.push({
      kind: "shape",
      points: [
        [x, y],
        [x + width, y],
        [x + width, y + height],
        [x, y + height],
      ],
    })
  }
  function diagonal(x: number, y: number, x2: number, y2: number, half: number) {
    elements.push({
      kind: "shape",
      points: [
        [x, y - half],
        [x2, y2 - half],
        [x2, y2 + half],
        [x, y + half],
      ],
    })
  }
  function overall(
    x: number,
    y: number,
    width: number,
    height: number,
    length: number,
    depth: number,
  ) {
    line(x, y - 1, x, y - 7)
    line(x + width, y - 1, x + width, y - 7)
    line(x, y - 6, x + width, y - 6)
    tick(x, y - 6)
    tick(x + width, y - 6)
    label(x + width / 2, y - 8, mark(length))
    line(x - 1, y, x - 7, y)
    line(x - 1, y + height, x - 7, y + height)
    line(x - 6, y, x - 6, y + height)
    tick(x - 6, y)
    tick(x - 6, y + height)
    label(x - 8, y + height / 2, mark(depth), ink, true)
  }
  return { elements, label, line, tick, box, diagonal, overall }
}

/** Front view shows cumulative left-face marks below and centre spans above. */
export function frontView({ layout: l, fl, pitch }: Model): Drawing {
  const d = drawing(),
    s = Math.min(158 / fl, 50 / l.leg),
    x = 93 - (fl * s) / 2,
    y = 13,
    b = y + l.leg * s
  const { stations, t, w } = l
  d.overall(x, y, fl * s, l.leg * s, fl, l.leg)
  if (l.braces)
    for (const start of stations.length === 2 ? [0] : [0, fl - pitch - t]) {
      d.diagonal(
        x + start * s,
        b - l.low * s,
        x + (start + pitch + t) * s,
        b - l.high * s,
        l.rearHalf * s,
      )
    }
  for (const offset of stations) d.box(x + offset * s, y, t * s, l.leg * s)
  for (const z of l.shelf ? [l.topZ, l.shelfZ] : [l.topZ]) d.box(x, b - (z + w) * s, fl * s, w * s)
  d.line(x, b + 5, x + (fl - t) * s, b + 5)
  for (const [i, offset] of stations.entries()) {
    const left = x + offset * s,
      centre = left + (t * s) / 2
    d.line(left, b + 1, left, b + 7, green)
    d.tick(left, b + 5)
    const target = pitch * s < 11 ? 93 + (i - (stations.length - 1) / 2) * 12 : left
    if (target !== left) d.line(left, b + 7, target, b + 9, green)
    d.label(target, b + 12, mark(offset), green)
    d.line(centre, y - 1, centre, y - 2.5, green)
    if (i) {
      d.line(centre - pitch * s, y - 2, centre, y - 2, green)
      if (pitch * s >= 11) d.label(centre - (pitch * s) / 2, y - 3, mark(pitch), green)
    }
  }
  if (pitch * s < 11) d.label(93, y - 3, `${stations.length - 1} × ${mark(pitch)}`, green)
  return { elements: d.elements, height: b + 18 }
}

/** Right end viewed from outside. The front foot is at the left. */
export function sideView({ layout: l }: Model): Drawing {
  const d = drawing(),
    s = Math.min(113 / l.fd, 49 / l.leg),
    width = l.fd * s,
    x = 79 - width / 2,
    y = 12,
    b = y + l.leg * s
  const { fd, w, t } = l
  d.overall(x, y, width, l.leg * s, fd, l.leg)
  if (l.braces) d.diagonal(x, b - l.high * s, x + width, b - l.low * s, l.sideHalf * s)
  for (const offset of [0, fd - w]) d.box(x + offset * s, y, w * s, l.leg * s)
  for (const z of l.shelf ? [l.topZ, l.shelfZ] : [l.topZ]) {
    const top = b - (z + w) * s
    d.box(x + t * s, top, (fd - 2 * t) * s, w * s)
    for (const offset of [0, fd - t]) d.box(x + offset * s, top, t * s, w * s)
  }
  const right = x + width
  const marks: [number, string][] = [
    [l.leg, "Rail top"],
    [l.topZ, "Underside"],
  ]
  if (l.shelf) marks.push([l.shelfZ + w, "Shelf rail top"], [l.shelfZ, "Underside"])
  marks.push([0, "Foot"])
  let prev = 0
  for (const [z, name] of marks) {
    const level = b - z * s,
      labelY = Math.max(level, prev + 5)
    d.line(right + 1, level, right + 4, level)
    d.line(right + 4, level, right + 9, labelY)
    d.label(right + 10, labelY + 1, `${mark(z)}  ${name}`, green, false, "left")
    prev = labelY
  }
  d.label(x, b + 6, "Front")
  d.label(right, b + 6, "Rear")
  d.label(x + width / 2, b + 12, `Legs from front  0–${w} and ${fd - w}–${fd}`, green)
  return { elements: d.elements, height: b + 15 }
}

export function joistPlans({ layout: { top, shelf } }: Model) {
  if (shelf && shelf.length === top.length && shelf.every((pos, i) => pos === top[i]))
    return [{ title: "Top and shelf", positions: top }]
  const plans = [{ title: "Top", positions: top }]
  if (shelf) plans.push({ title: "Shelf", positions: shelf })
  return plans
}

/** Fan out closely spaced leaders so long mark values remain readable. */
export function topView({ layout: l, fl }: Model, positions: number[]): Drawing {
  const d = drawing(),
    s = Math.min(157 / fl, 70 / l.fd),
    width = fl * s,
    x = 93 - width / 2,
    y = 13,
    b = y + l.fd * s
  const { t, w, fd } = l
  d.overall(x, y, width, fd * s, fl, fd)
  for (const side of [0, fd - t]) d.box(x, y + side * s, width, t * s)
  for (const station of l.stations) {
    d.box(x + station * s, y + t * s, t * s, (w - t) * s)
    if (l.frontStations.includes(station))
      d.box(x + station * s, y + (fd - w) * s, t * s, (w - t) * s)
  }
  const fanOut = positions.some((pos, i) => i > 0 && (pos - positions[i - 1]) * s < 4)
  for (const [i, offset] of positions.entries()) {
    const edge = x + offset * s
    d.box(edge, y + t * s, t * s, (fd - 2 * t) * s)
    const target = fanOut ? 12 + (i * 158) / (positions.length - 1) : edge
    d.label(target, b + 25, String(i + 1), ink)
    d.line(edge, b - t * s, edge, b + 2, green)
    d.line(edge, b + 2, target, b + 9, green)
    d.label(target + 1, b + 10, mark(offset), green, true, "right")
  }
  d.label(x, y - 1, "Left end", ink, false, "left")
  d.label(x + width, y - 1, "Rear", ink, false, "right")
  d.label(93, b + 29, "Front rail · Joist numbers and left edges from the left frame end", green)
  return { elements: d.elements, height: b + 33 }
}

export const positionRows = (positions: number[], t: number) =>
  positions.map((x, i) => [String(i + 1), x.toFixed(1), (x + t / 2).toFixed(1), (x + t).toFixed(1)])
export const positionColumns = ["No.", "Left edge", "Centre", "Right edge"]
