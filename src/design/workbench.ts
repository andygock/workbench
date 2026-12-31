import type { Assembly, Cut, Design, Part, XYZ } from "./design.ts"

import { type Panel, panels } from "./panels.ts"
export const sections = {
  "90 × 35": { w: 90, t: 35 },
  "90 × 45": { w: 90, t: 45 },
  "70 × 35": { w: 70, t: 35 },
}
export type Section = keyof typeof sections
const defaults = {
  panel: "board" as Panel,
  shelfPanel: "board" as Panel,
  section: "90 × 35" as Section,
  length: 3000,
  depth: 800,
  height: 950,
  pairs: 2,
  shelf: true,
  braces: false,
  openFront: false,
  ownWorktop: false,
  ownShelf: false,
  shelfTop: 250,
  front: 75,
  rear: 75,
  end: 0,
  topSpacing: 600,
  shelfSpacing: 600,
}
export type Parameters = typeof defaults

/** Describe only fitted panels excluded from the purchasing plan. */
export function supplyNote(p: Parameters) {
  const ownShelf = p.shelf && p.ownShelf
  if (p.ownWorktop && ownShelf) return "You supply the worktop and lower shelf panels."
  if (p.ownWorktop) return "You supply the worktop panel."
  if (ownShelf) return "You supply the lower shelf panel."
  return ""
}

/** Only a fitted shelf needs clearance below the top frame. */
export function minimumHeight(p: Parameters) {
  return p.shelf ? Math.max(650, p.shelfTop + 310) : 650
}

/** Retain the previous shelf setting until refitting it to a shorter frame. */
export function setShelf(p: Parameters, shelf: boolean) {
  return { ...p, shelf, shelfTop: shelf ? Math.min(p.shelfTop, p.height - 310) : p.shelfTop }
}

const pine = 480 / 1e9,
  board = 680 / 1e9
type Point = [number, number]
function rectangle(x: number, y: number, a: number, b: number): Point[] {
  return [
    [x, y],
    [x + a, y],
    [x + a, y + b],
    [x, y + b],
  ]
}

/** Reproduce the Garage Workbench joinery timeline, including pattern end exceptions. */
function build(p: Parameters) {
  const shelfDeck = panels[p.shelfPanel].thickness
  const topDeck = panels[p.panel].thickness
  const { w, t } = sections[p.section]
  const area = t * w
  const { length, depth, height, pairs, shelf, braces, front, rear, end, shelfTop } = p
  const fl = length - 2 * end,
    fd = depth - front - rear,
    leg = height - topDeck,
    topZ = leg - w,
    shelfZ = shelfTop - shelfDeck - w
  const bays = pairs + 1,
    pitch = (fl - t) / bays,
    joist = fd - 2 * t
  const high = topZ - w / 2 - 30,
    low = shelf ? shelfTop + w / 2 + 30 : topZ - 3.5 * w
  const rise = high - low
  // Leave a clear band between layers even when the back edge projects above
  // the front edge in the default oblique view.
  const gap = 110
  const railSpread = 150
  const railLift = w + gap / 2
  const rearSpan = pitch + t
  const rearHalf = (w / 2) * Math.hypot(1, rise / rearSpan)
  const sideHalf = (w / 2) * Math.hypot(1, rise / fd)
  const rearLift = leg + gap - low + rearHalf
  const rearSpread = 260
  const topBase = braces ? high + rearLift + rearHalf : leg
  const frameGap = gap + (fd + railSpread) / 2 + railLift
  const upperZ = topBase + frameGap + (braces ? rearSpread / 2 : 0)
  const shelfSheetZ = -gap - fd / 2 - shelfDeck
  const lowerZ = shelfSheetZ - frameGap - w
  const parts: Part[] = [],
    fitted: Cut[] = []
  function timber(name: string, length: number, quantity: number, detail = "Square ends") {
    fitted.push({ name, material: "pine", length, width: w, thickness: t, quantity, detail })
  }
  function add(
    profile: Point[],
    axis: Part["axis"],
    start: number,
    offset: XYZ,
    material: Part["material"] = "pine",
    depth = t,
  ) {
    parts.push({ profile, axis, start, offset, depth, material })
  }
  const stations = Array.from({ length: bays + 1 }, (_, i) => i * pitch)
  const frontStations = p.openFront ? [stations[0], stations[bays]] : stations
  const legCount = stations.length + frontStations.length
  timber(
    "Leg",
    leg,
    legCount,
    `${t} × ${w} mm top rebate${shelf ? `, ${t} × ${w} mm housing at ${shelfZ} mm from foot` : ""}`,
  )
  const legShape: Point[] = [
    [0, 0],
    [w, 0],
    [w, leg],
    [t, leg],
    [t, topZ],
    [0, topZ],
  ]
  if (shelf) legShape.push([0, shelfZ + w], [t, shelfZ + w], [t, shelfZ], [0, shelfZ])
  for (const x of stations) {
    const dx = (x / (fl - t) - 0.5) * 320
    if (frontStations.includes(x)) add(legShape, 0, x, [dx, 0, 0])
    add(
      legShape.map(([y, z]) => [fd - y, z]),
      0,
      x,
      [dx, 0, 0],
    )
  }
  function frame(name: string, z: number, max: number, explodedZ: number) {
    const divisions = Math.ceil(pitch / max)
    const positions: number[] = []
    for (let bay = 0; bay < bays; bay++) {
      // In short bays the end inset can consume more than one joist spacing.
      // Redistribute only that bay and keep the preceding joists clear of the legs.
      const tightEnd = bay === bays - 1 && pitch / divisions < 3 * t
      const run = tightEnd ? pitch - 2 * t : pitch
      const intervals = Math.ceil(run / max)
      for (let j = 0; j < intervals; j++) {
        positions.push(stations[bay] + t + Math.min((j * run) / intervals, pitch - 2 * t))
      }
    }
    // The last joist is inset on the opposite side of the end leg.
    positions.push(fl - 2 * t)
    const count = positions.length
    timber(`${name} rail`, fl, 2)
    timber(`${name} joist`, joist, count)
    for (const side of [-1, 1])
      add(rectangle(0, z, fl, w), 1, side < 0 ? 0 : fd - t, [
        0,
        side * railSpread,
        explodedZ - z + side * railLift,
      ])
    const spreadPitch = Math.max((fl + 320 - t) / (count - 1), t + gap)
    for (const [i, x] of positions.entries()) {
      const spreadX = (fl - t) / 2 + (i - (count - 1) / 2) * spreadPitch
      add(rectangle(t, z, joist, w), 0, x, [spreadX - x, 0, explodedZ - z])
    }
    const spacing = Math.max(...positions.slice(1).map((x, i) => x - positions[i]))
    return { mass: (2 * fl + count * joist) * area * pine, spacing, positions }
  }
  const upper = frame("Top", topZ, p.topSpacing, upperZ)
  const lower = shelf ? frame("Shelf", shelfZ, p.shelfSpacing, lowerZ) : null
  // Supplied sheets remain fitted, including their mass and load contribution.
  fitted.push({
    name: "Worktop",
    material: "board",
    panel: p.panel,
    length,
    width: depth,
    thickness: topDeck,
    quantity: 1,
    detail: "Square edges",
  })
  add(
    rectangle(-end, -front, length, depth),
    2,
    leg,
    [0, 0, upperZ + w + frameGap + front / 2 - leg],
    "board",
    topDeck,
  )
  const deckMass = length * depth * topDeck * board
  const upperMass = upper.mass + deckMass
  let shelfMass = 0
  let mass = upperMass + legCount * (leg - t * (shelf ? 2 : 1)) * area * pine
  if (lower) {
    let removed = 0
    function shelfEdge(legs: number[]) {
      const edge: Point[] = []
      for (const x of legs) {
        const a = Math.max(0, x - 1),
          b = Math.min(fl, x + t + 1)
        if (a > 0) edge.push([a, 0])
        edge.push([a, w + 1], [b, w + 1])
        if (b < fl) edge.push([b, 0])
        removed += (b - a) * (w + 1)
      }
      return edge
    }
    add(
      [
        ...shelfEdge(frontStations),
        ...shelfEdge(stations)
          .reverse()
          .map<Point>(([x, y]) => [x, fd - y]),
      ],
      2,
      shelfZ + w,
      [0, 0, shelfSheetZ - shelfZ - w],
      "board",
      shelfDeck,
    )
    fitted.push({
      name: "Shelf",
      material: "board",
      panel: p.shelfPanel,
      length: fl,
      width: fd,
      thickness: shelfDeck,
      quantity: 1,
      detail: `Both edges, ${t + 1} × ${w + 1} mm corners${
        pairs
          ? `, ${t + 2} × ${w + 1} mm internal notches centred at ${stations
              .slice(1, -1)
              .map((x) => (x + t / 2).toFixed(1))
              .join(", ")} mm from left${p.openFront ? ", rear edge only" : ""}`
          : ""
      }`,
    })
    shelfMass = (fl * fd - removed) * shelfDeck * board
    mass += lower.mass + shelfMass
  }
  // A plumb cut projects more than the stock width vertically on steep braces.
  let braceWarning = ""
  function brace(span: number, half: number, back: boolean) {
    const edge = Math.hypot(span, rise)
    const count = back ? Math.min(2, bays) : 2
    timber(
      back ? "Rear brace" : "End brace",
      edge + (w * rise) / span,
      count,
      `Parallel cuts ${((Math.atan2(rise, span) * 180) / Math.PI).toFixed(2)}° off square`,
    )
    mass += count * edge * area * pine
    for (let i = 0; i < count; i++) {
      const [a, b] = !back && i ? [high, low] : [low, high]
      const x = back ? i * (fl - span) : 0
      add(
        [
          [x, a - half],
          [x + span, b - half],
          [x + span, b + half],
          [x, a + half],
        ],
        back ? 1 : 0,
        back ? fd - w - t : i ? fl - 2 * t : t,
        back
          ? [count === 1 ? 0 : i ? gap : -gap, rearSpread + w + t, rearLift]
          : [(i ? 1 : -1) * (320 + fd * 0.6), 0, leg / 2 - (high + low) / 2],
      )
    }
  }
  if (braces) {
    brace(rearSpan, rearHalf, true)
    brace(fd, sideHalf, false)
    // At the left crossing the end brace is lowest at y = fd - w - t and
    // the rear brace highest at x = 2t. The right crossing is its mirror.
    const crossingGap = rise * ((fd - w - t) / fd - (2 * t) / rearSpan)
    // With two bays the parallel rear braces also share the centre leg width.
    const rearOverlap = bays === 2 && (rise * pitch) / rearSpan < 2 * rearHalf
    const overlap = crossingGap < rearHalf + sideHalf || rearOverlap
    const frameClash = high + Math.max(rearHalf, sideHalf) > topZ
    if (overlap && frameClash)
      braceWarning =
        "Diagonal braces overlap and clash with the frame. Increase leg spacing or omit the braces before cutting."
    else if (overlap)
      braceWarning =
        "Diagonal braces overlap. Increase the brace rise or omit the braces before cutting."
    else if (frameClash)
      braceWarning =
        "Insufficient brace clearance. Increase frame depth or leg spacing, or reduce the brace rise before cutting."
  }
  const frontSpan = (fl - t) / (frontStations.length - 1)
  const assembly: Assembly = {
    parts,
    cuts: fitted.filter(
      (c) => !((c.name === "Worktop" && p.ownWorktop) || (c.name === "Shelf" && p.ownShelf)),
    ),
    size: [length, depth, height],
    mass,
  }
  return {
    ...assembly,
    shelfMass,
    // Each batch of identical blanks is emitted in assembly order, including supplied sheets.
    members: fitted
      .flatMap((cut) => Array.from({ length: cut.quantity }, (_, index) => ({ cut, index })))
      .map(({ cut, index }, id) => {
        const part = parts[id]
        let label = cut.quantity === 1 ? cut.name : `${cut.name} ${index + 1}`
        if (cut.name === "Leg") {
          const side = part.profile[0][0] === 0 ? "Front" : "Rear"
          label = `${side} leg ${stations.indexOf(part.start) + 1}`
        }
        if (cut.name.endsWith(" rail")) label = `${cut.name} · ${index === 0 ? "front" : "rear"}`
        return { cut, index, label }
      }),
    layout: {
      t,
      w,
      fd,
      leg,
      topZ,
      shelfZ,
      stations,
      frontStations,
      braces,
      low,
      high,
      rearHalf,
      sideHalf,
      top: upper.positions,
      shelf: lower?.positions,
    },
    section: p.section,
    centre: [fl / 2, (fd + rear - front) / 2, height / 2] as XYZ,
    upperMass,
    deckMass,
    topDeck,
    joistMass: joist * area * pine,
    railMass: fl * area * pine,
    braceClash: !!braceWarning,
    braceWarning,
    pitch,
    frontSpan,
    opening: {
      height: topZ - (shelf ? shelfTop : 0),
      width: frontSpan - t,
      left: t,
      bays: frontStations.length - 1,
    },
    fl,
    topPitch: upper.spacing,
    shelfPitch: lower?.spacing,
  }
}
export const workbench: Design<Parameters, Model> = {
  defaults,
  id: "garage-workbench",
  name: "Garage Workbench",
  build,
}
export const referenceStress = 6
export const stressNote = `The original model chose ${referenceStress} MPa as a comparison point without a documented design basis. It only sets the comparison payload. It is neither an MGP10 allowable stress nor a failure load.`

/** CAD RailSag and RailPayload use two simply supported rails under uniform load.
 * This bending comparison does not establish a safe working load.
 */
export function analyse(
  { upperMass, frontSpan: pitch, fl, section: size }: Model,
  payload: number,
) {
  const { w, t } = sections[size]
  const modulus = 10000
  const inertia = (t * w ** 3) / 12,
    section = (t * w ** 2) / 6
  const load = ((payload + upperMass) * 9.81) / (2 * fl)
  return {
    sag: (5 * load * pitch ** 4) / (384 * modulus * inertia),
    bending: (load * pitch ** 2) / (8 * section),
    comparison: Math.max(
      0,
      (16 * referenceStress * section * fl) / (9.81 * pitch ** 2) - upperMass,
    ),
  }
}

/** Complete assembly and derived dimensions for one bench configuration. */
export type Model = ReturnType<typeof build>
