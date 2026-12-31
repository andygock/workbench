import type { XYZ } from "./design.ts"
import { frameLoads, joistEndReference } from "./frameLoads.ts"
import type { Model } from "./workbench.ts"

export const diameter = 2.8
type Kind = "joist" | "seat" | "panel" | "brace"
export type Nail = {
  head: XYZ
  tip: XYZ
  length: number
  embed: number
  receiver: number
  issues: string[]
}
export type Joint = {
  group: string
  name: string
  kind: Kind
  parts: [number, number]
  nails: Nail[]
  demand?: number
  pressure?: number
  issues: string[]
}
export const fixingDefaults = { pilot: false, spacing: 300, horizontal: 100, shelfPayload: 0 }
export type FixingOptions = typeof fixingDefaults

/** Shortest distance between two orthogonal or parallel axis-aligned shanks. */
function gap(a: Nail, b: Nail) {
  return Math.hypot(
    ...a.head.map((x, i) =>
      Math.max(
        0,
        Math.min(x, a.tip[i]) - Math.max(b.head[i], b.tip[i]),
        Math.min(b.head[i], b.tip[i]) - Math.max(x, a.tip[i]),
      ),
    ),
  )
}

/** Generate candidate positions in the original frame datum. Keep failed
 * candidates for diagnosis rather than silently omitting a necessary joint. */
export function fixingPlan(model: Model, payload: number, options: FixingOptions) {
  const { layout: l, fl, members, parts } = model
  const { t, w, fd } = l
  const end = options.pilot ? 28 : 56
  if (options.spacing < 100 || options.spacing > 450)
    throw new RangeError("Panel spacing must be 100–450 mm")
  const edge = 14
  const joints: Joint[] = []
  const id = (name: string, index = 0) =>
    members.findIndex((m) => m.cut.name === name && m.index === index)
  const leg = (x: number, rear: boolean) =>
    members.findIndex(
      (m, i) =>
        m.cut.name === "Leg" && parts[i].start === x && (parts[i].profile[0][0] === 0) !== rear,
    )
  function joint(
    group: string,
    name: string,
    kind: Kind,
    first: number,
    second: number,
    demand?: number,
  ) {
    const item: Joint = { group, name, kind, parts: [first, second], nails: [], issues: [], demand }
    joints.push(item)
    return item
  }
  function drive(
    j: Joint,
    head: XYZ,
    axis: 0 | 1 | 2,
    sign: number,
    length: number,
    face: number,
    receiver: number,
    clearEnd: number,
    clearEdge: number,
  ) {
    const tip: XYZ = [...head]
    tip[axis] += sign * length
    const embed = length - face
    const issues: string[] = []
    if (embed >= receiver) issues.push("Tip reaches or breaks through far face")
    if (embed < (j.kind === "joist" ? 42 : 28)) issues.push("Short penetration")
    if (clearEnd < end - 1e-6) issues.push(`End clearance ${+clearEnd.toFixed(1)} < ${end} mm`)
    if (clearEdge < edge - 1e-6) issues.push(`Edge clearance ${+clearEdge.toFixed(1)} < 14 mm`)
    j.nails.push({ head, tip, length, embed, receiver, issues })
  }
  const upper = frameLoads(model, payload)
  const lower = l.shelf ? frameLoads(model, options.shelfPayload, { kind: "shelf" }) : undefined
  const short = t === 45 ? 75 : 65
  for (const level of ["Top", "Shelf"] as const) {
    const top = level === "Top"
    const positions = top ? l.top : l.shelf
    if (!positions) continue
    const z = top ? l.topZ : l.shelfZ
    const board = id(top ? "Worktop" : "Shelf")
    const thickness = parts[board].depth
    const panel = members[board].label
    const railName = `${level} rail`
    const joistName = `${level} joist`
    const panelLine = (
      receiver: number,
      axis: 0 | 1,
      start: number,
      finish: number,
      fixed: number,
    ) => {
      const j = joint(
        `${panel} to ${axis === 0 ? "rail" : "joist"}`,
        members[receiver].label,
        "panel",
        board,
        receiver,
      )
      // Keep panel nails out of the paths of horizontal frame nails. On
      // rails walk the clear intervals, retaining the first and last clear marks.
      const excluded =
        axis === 0
          ? joints.filter((item) => item.parts[0] === receiver).map((item) => item.nails[0].head[0])
          : []
      const stations = fixed < fd / 2 ? l.frontStations : l.stations
      const clear = (u: number) =>
        excluded.every((x) => Math.abs(x - u) >= end - 1e-6) &&
        (top || stations.every((x) => u <= x - 1 - edge || u >= x + t + 1 + edge))
      const locations: number[] = []
      if (axis === 0) {
        let first = start,
          last = finish
        while (first <= last && !clear(first)) first++
        while (last >= first && !clear(last)) last--
        if (first <= last) locations.push(first)
        let previous = first
        while (last - previous >= end) {
          let next = Math.min(last, previous + options.spacing)
          if (next < last && last - next < end) next = last - end
          while (next - previous >= end && !clear(next)) next--
          if (next - previous < end) {
            next = previous + end
            while (next <= last && !clear(next)) next++
          }
          if (next > last) break
          locations.push(next)
          previous = next
        }
      } else {
        const intervals = Math.max(1, Math.ceil((finish - start) / options.spacing))
        for (let i = 0; i <= intervals; i++)
          locations.push(start + ((finish - start) * i) / intervals)
      }
      for (const u of locations) {
        const x = axis === 0 ? u : fixed
        const y = axis === 0 ? fixed : u
        drive(
          j,
          [x, y, z + w + thickness],
          2,
          -1,
          65,
          thickness,
          w,
          axis === 0 ? Math.min(x, fl - x) : Math.min(y - t, fd - t - y),
          t / 2,
        )
      }
      if (!j.nails.length) j.issues.push("No clear fixing positions")
      const marks = j.nails.map((n) => n.head[axis])
      if (
        [...marks, finish].some((x, i) => x - (i ? marks[i - 1] : start) > options.spacing + 1e-6)
      )
        j.issues.push("Clearances interrupt target spacing")
    }
    for (const rear of [false, true]) {
      const side = rear ? "Rear" : "Front"
      const rail = id(railName, +rear)
      const y = rear ? fd : 0
      const sign = rear ? -1 : 1
      for (const [i, x] of positions.entries()) {
        const j = joint(
          `${level} joist ends`,
          `${side} · ${members[id(joistName, i)].label}`,
          "joist",
          rail,
          id(joistName, i),
          (top ? upper : lower)?.points[i].force,
        )
        // Shift within the joist face only when both edge margins can be preserved.
        const centre = Math.max(
          x + edge,
          Math.min(x + t - edge, Math.max(end, Math.min(fl - end, x + t / 2))),
        )
        for (const h of [edge, w - edge])
          drive(
            j,
            [centre, y, z + h],
            1,
            sign,
            90,
            t,
            fd - 2 * t,
            Math.min(centre, fl - centre),
            Math.min(centre - x, x + t - centre, h, w - h),
          )
        if (top ? upper.uplift || upper.edgeLift : lower?.uplift || lower?.edgeLift)
          j.issues.push("Support contact uncertain")
      }
      for (const [station, x] of (rear ? l.stations : l.frontStations).entries()) {
        const receiver = leg(x, rear)
        const j = joint(
          top ? "Top rebates" : "Shelf housings",
          members[receiver].label,
          "seat",
          rail,
          receiver,
        )
        const loads = top ? upper : lower
        if (loads && !loads.uplift && !loads.edgeLift)
          j.pressure = loads.rails[+rear].reactions[station] / (t * t)
        const centre = x + t / 2
        for (const h of [edge, w - 28])
          drive(
            j,
            [centre, y, z + h],
            1,
            sign,
            short,
            t,
            w - t,
            Math.min(centre, fl - centre, l.leg - z - h, z + h),
            Math.min(t / 2, h, w - h),
          )
      }
      panelLine(rail, 0, end, fl - end, rear ? fd - t / 2 : t / 2)
    }
    for (const [i, x] of positions.entries()) {
      const inset = Math.max(90 + end, top ? 0 : w + 1 + edge)
      panelLine(id(joistName, i), 1, inset, fd - inset, x + t / 2)
    }
  }
  for (const [i, m] of members.entries()) {
    if (!m.cut.name.endsWith("brace")) continue
    const rear = m.cut.name === "Rear brace"
    const [a, b, , d] = parts[i].profile
    const span = b[0] - a[0]
    const slope = (b[1] - a[1]) / span
    for (const far of [false, true]) {
      const u = far ? b[0] - (rear ? t : w) / 2 : a[0] + (rear ? t : w) / 2
      const z = (a[1] + d[1]) / 2 + slope * (u - a[0])
      const x = rear ? (far ? b[0] - t : a[0]) : m.index ? fl - t : 0
      const legId = leg(
        rear ? l.stations.reduce((p, q) => (Math.abs(q - x) < Math.abs(p - x) ? q : p)) : x,
        rear || far,
      )
      const j = joint(
        `${m.cut.name} ends`,
        `${m.label} · ${members[legId].label}`,
        "brace",
        rear ? i : legId,
        rear ? legId : i,
      )
      const along = Math.min(u - a[0], b[0] - u) * Math.hypot(1, slope)
      if (rear) drive(j, [u, fd - w - t, z], 1, 1, short, t, w, along, t / 2)
      else
        drive(
          j,
          [m.index ? fl : 0, u, z],
          0,
          m.index ? -1 : 1,
          short,
          t,
          t,
          along,
          Math.min(u, fd - u, w / 2),
        )
      if (model.braceClash) j.issues.push("Brace clearance conflict")
      if (z >= l.topZ || (l.shelf && z <= l.shelfZ + w)) j.issues.push("Check housing overlap")
    }
  }
  // Check neighbouring groups on shared timber as well as shank collisions across axes.
  const all = joints.flatMap((j) => j.nails.map((n) => ({ n, j })))
  for (const [i, { j, n }] of all.entries()) {
    for (let k = 0; k < i; k++) {
      const { n: b, j: other } = all[k]
      const separation = gap(n, b)
      const issue =
        separation < diameter
          ? "Shank collision"
          : j.parts.some((p) => other.parts.includes(p)) &&
              separation + 1e-6 <
                (j === other && j.kind === "joist" ? (options.pilot ? 8.4 : 28) : end)
            ? "Check spacing on shared timber"
            : ""
      if (issue) {
        n.issues.push(issue)
        b.issues.push(issue)
      }
    }
  }
  for (const j of joints)
    j.issues = [...new Set([...j.issues, ...j.nails.flatMap((n) => n.issues)])]
  const quantities = [...new Set(all.map(({ n }) => n.length))]
    .sort((a, b) => a - b)
    .map((length) => {
      const items = all.filter(({ n }) => n.length === length)
      return {
        length,
        count: items.length,
        flagged: items.filter(({ j }) => j.issues.length).length,
      }
    })
  // Count required interfaces independently of the generated candidates.
  const seats = l.stations.length + l.frontStations.length
  const interfaces = (positions: number[]) => seats + 2 * positions.length + positions.length + 2
  const required =
    interfaces(l.top) +
    (l.shelf ? interfaces(l.shelf) : 0) +
    2 * members.filter((m) => m.cut.name.endsWith("brace")).length
  const covered = new Set(joints.filter((j) => j.nails.length).map((j) => j.parts.join("/"))).size
  return { joints, quantities, count: all.length, required, covered }
}

/** Compare direct shear only. Invalid geometry cannot substantiate a capacity. */
export function jointShear(j: Joint) {
  if (j.kind !== "joist" || j.demand === undefined || j.issues.length || !j.nails.length)
    return null
  const resistance = (j.nails.length * joistEndReference) / 2
  return { perNail: j.demand / j.nails.length, resistance, ratio: j.demand / resistance }
}

/** Ideal pin-ended diagonals with two end springs in series. Displacement
 * is between brace seats, not at bench height. No stiffness credited to panels. */
export function racking(model: Model, joints: Joint[], options: FixingOptions) {
  const slip = 480 ** 1.5 * (options.pilot ? diameter / 23 : diameter ** 0.8 / 30)
  return ["Rear brace", "End brace"].map((name, index) => {
    const braces = model.members.flatMap((member, i) => {
      if (member.cut.name !== name) return []
      const ends = joints.filter((j) => j.kind === "brace" && j.parts.includes(i))
      if (ends.length !== 2 || ends.some((j) => !j.nails.length)) return []
      const [a, b] = ends.map((j) => j.nails[0].head)
      const run = Math.abs(b[index] - a[index])
      const length = Math.hypot(run, b[2] - a[2])
      const cosine = run / length
      const stiffness =
        cosine ** 2 /
        (length / (10000 * model.layout.t * model.layout.w) +
          ends.reduce((sum, j) => sum + 1 / (slip * j.nails.length), 0))
      return [{ stiffness, cosine, flagged: ends.some((j) => j.issues.length) }]
    })
    const stiffness = braces.reduce((s, b) => s + b.stiffness, 0)
    const drift = stiffness ? options.horizontal / stiffness : null
    const axial =
      drift === null ? null : Math.max(...braces.map((b) => (drift * b.stiffness) / b.cosine))
    return { name, stiffness, drift, axial, flagged: braces.some((b) => b.flagged) }
  })
}
