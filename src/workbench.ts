import type { Assembly, Cut, Design, Part, XYZ } from "./design.ts"

const defaults = {
  length: 3000,
  depth: 800,
  height: 950,
  pairs: 2,
  shelf: true,
  braces: true,
  shelfTop: 250,
  front: 75,
  rear: 75,
  end: 0,
  topSpacing: 600,
  shelfSpacing: 600,
}
export type Parameters = typeof defaults
const t = 35,
  w = 90,
  deck = 19
const area = t * w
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
  const { length, depth, height, pairs, shelf, braces, front, rear, end, shelfTop } = p
  const fl = length - 2 * end,
    fd = depth - front - rear,
    leg = height - deck,
    topZ = leg - w,
    shelfZ = shelfTop - deck - w
  const bays = pairs + 1,
    pitch = (fl - t) / bays,
    joist = fd - 2 * t
  const high = topZ - w / 2 - 30,
    low = shelf ? shelfTop + w / 2 + 30 : topZ - 3.5 * w
  const rise = high - low
  const parts: Part[] = [],
    cuts: Cut[] = []
  function timber(name: string, length: number, quantity: number, detail = "Square ends") {
    cuts.push({ name, material: "pine", length, width: w, thickness: t, quantity, detail })
  }
  function add(
    profile: Point[],
    axis: Part["axis"],
    start: number,
    offset: XYZ,
    material: Part["material"] = "pine",
  ) {
    parts.push({ profile, axis, start, offset, depth: material === "pine" ? t : deck, material })
  }
  const stations = Array.from({ length: bays + 1 }, (_, i) => i * pitch)
  timber(
    "Leg",
    leg,
    stations.length * 2,
    `35 × 90 mm top rebate${shelf ? `, 35 × 90 mm housing at ${shelfZ} mm from foot` : ""}`,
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
    add(legShape, 0, x, [dx, 0, 0])
    add(
      legShape.map(([y, z]) => [fd - y, z]),
      0,
      x,
      [dx, 0, 0],
    )
  }
  function frame(name: string, z: number, max: number, direction: number) {
    const divisions = Math.ceil(pitch / max),
      count = bays * divisions + 1
    timber(`${name} rail`, fl, 2)
    timber(`${name} joist`, joist, count)
    for (const side of [-1, 1])
      add(rectangle(0, z, fl, w), 1, side < 0 ? 0 : fd - t, [0, side * 270, direction * 135])
    for (let i = 0; i < count; i++) {
      // The last joist is inset on the opposite side of the end leg.
      const x = i === count - 1 ? fl - 2 * t : t + (i * pitch) / divisions
      add(rectangle(t, z, joist, w), 0, x, [(x / fl - 0.5) * 320, 0, direction * 235])
    }
    return { mass: (2 * fl + count * joist) * area * pine, spacing: pitch / divisions }
  }
  const upper = frame("Top", topZ, p.topSpacing, 1)
  const lower = shelf ? frame("Shelf", shelfZ, p.shelfSpacing, -1) : null
  cuts.push({
    name: "Worktop",
    material: "board",
    length,
    width: depth,
    thickness: deck,
    quantity: 1,
    detail: "Square edges",
  })
  add(rectangle(-end, -front, length, depth), 2, leg, [0, 0, 545], "board")
  const upperMass = upper.mass + length * depth * deck * board
  let mass = upperMass + stations.length * 2 * (leg - t * (shelf ? 2 : 1)) * area * pine
  if (lower) {
    const edge: Point[] = []
    let removed = 0
    for (const x of stations) {
      const a = Math.max(0, x - 1),
        b = Math.min(fl, x + t + 1)
      if (a > 0) edge.push([a, 0])
      edge.push([a, w + 1], [b, w + 1])
      if (b < fl) edge.push([b, 0])
      removed += (b - a) * (w + 1)
    }
    add(
      [...edge, ...edge.reverse().map<Point>(([x, y]) => [x, fd - y])],
      2,
      shelfZ + w,
      [0, -180, 100],
      "board",
    )
    cuts.push({
      name: "Shelf",
      material: "board",
      length: fl,
      width: fd,
      thickness: deck,
      quantity: 1,
      detail: `Both edges, 36 × 91 mm corners${
        pairs
          ? `, 37 × 91 mm internal notches centred at ${stations
              .slice(1, -1)
              .map((x) => (x + t / 2).toFixed(1))
              .join(", ")} mm from left`
          : ""
      }`,
    })
    mass += lower.mass + (fl * fd - 2 * removed) * deck * board
  }
  // A plumb cut projects more than the stock width vertically on steep braces.
  let braceClash = false
  function brace(span: number, back: boolean) {
    const edge = Math.hypot(span, rise),
      half = (w * edge) / span / 2
    if (high + half > topZ) braceClash = true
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
        back ? [0, 520, 0] : [i ? 430 : -430, 0, 0],
      )
    }
  }
  if (braces) {
    brace(pitch + t, true)
    brace(fd, false)
  }
  const assembly: Assembly = { parts, cuts, size: [length, depth, height], mass }
  return {
    ...assembly,
    centre: [fl / 2, (fd + rear - front) / 2, height / 2] as XYZ,
    upperMass,
    braceClash,
    pitch,
    fl,
    topPitch: upper.spacing,
    shelfPitch: lower?.spacing,
  }
}
export const workbench: Design<Parameters, ReturnType<typeof build>> = {
  defaults,
  name: "Garage Workbench",
  build,
}
/** CAD RailSag and RailPayload use two simply supported rails under uniform load.
 * This bending comparison does not establish a safe working load.
 */
export function analyse({ upperMass, pitch, fl }: ReturnType<typeof build>, payload: number) {
  const modulus = 10000,
    stress = 6
  const inertia = (t * w ** 3) / 12,
    section = (t * w ** 2) / 6
  const load = ((payload + upperMass) * 9.81) / (2 * fl)
  return {
    sag: (5 * load * pitch ** 4) / (384 * modulus * inertia),
    bending: (load * pitch ** 2) / (8 * section),
    comparison: Math.max(0, (16 * stress * section * fl) / (9.81 * pitch ** 2) - upperMass),
  }
}
