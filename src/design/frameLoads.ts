import type { Model } from "./workbench.ts"

type PointLoad = { x: number; force: number }

/** Continuous upright rail, constant EI, equal spans, simple end supports and
 * no settlement. Units are N and mm. End rotations are multiplied by EI.
 * Solve Clapeyron's three-moment equations before recovering seat reactions. */
export function continuousRail(span: number, bays: number, uniform: number, loads: PointLoad[]) {
  const segments = Array.from({ length: bays }, () => ({
    points: [] as PointLoad[],
    left: (uniform * span ** 3) / 24,
    right: (uniform * span ** 3) / 24,
    reaction: (uniform * span) / 2,
    total: uniform * span,
    mid: (5 * uniform * span ** 4) / 384,
  }))
  for (const { x, force } of loads) {
    const index = Math.min(bays - 1, Math.floor(x / span))
    const segment = segments[index]
    const a = x - index * span,
      b = span - a
    segment.points.push({ x: a, force })
    segment.total += force
    segment.reaction += (force * b) / span
    segment.left += (force * b * (span ** 2 - b ** 2)) / (6 * span)
    segment.right += (force * a * (span ** 2 - a ** 2)) / (6 * span)
    const near = Math.min(a, b)
    segment.mid += (force * near * (3 * span ** 2 - 4 * near ** 2)) / 48
  }
  const support = Array<number>(bays + 1).fill(0)
  const diagonal = Array<number>(bays + 1).fill(4)
  for (let i = 1; i < bays; i++) {
    support[i] = (-6 * (segments[i - 1].right + segments[i].left)) / span
    if (i > 1) {
      diagonal[i] -= 1 / diagonal[i - 1]
      support[i] -= support[i - 1] / diagonal[i - 1]
    }
  }
  for (let i = bays - 1; i > 0; i--) support[i] = (support[i] - support[i + 1]) / diagonal[i]
  const reactions = Array<number>(bays + 1).fill(0)
  let peakShear = 0,
    moment = 0,
    midspan = 0
  for (const [i, segment] of segments.entries()) {
    const left = segment.reaction + (support[i + 1] - support[i]) / span
    reactions[i] += left
    reactions[i + 1] += segment.total - left
    midspan = Math.max(
      midspan,
      Math.abs(segment.mid + ((support[i] + support[i + 1]) * span ** 2) / 16),
    )
    // Extreme moments occur at a point load, a support or a zero of shear.
    let shear = left,
      previous = 0,
      m = support[i]
    moment = Math.max(moment, Math.abs(m))
    for (const point of [...segment.points.sort((a, b) => a.x - b.x), { x: span, force: 0 }]) {
      const dx = point.x - previous
      peakShear = Math.max(peakShear, Math.abs(shear), Math.abs(shear - uniform * dx))
      if (uniform > 0 && shear > 0 && shear < uniform * dx)
        moment = Math.max(moment, Math.abs(m + shear ** 2 / (2 * uniform)))
      m += shear * dx - (uniform * dx ** 2) / 2
      moment = Math.max(moment, Math.abs(m))
      shear -= uniform * dx + point.force
      previous = point.x
    }
  }
  return { peakShear, moment, midspan, reactions, support }
}

export const assumptions =
  "Freestanding, level frame with continuous upper rails seated in the leg rebates. Uniform vertical load on the worktop only. Joists are simply supported between rail faces. Joist end connections are idealised without slip. Connection detailing is unverified."
export const distribution =
  "Worktop strips between joist midpoints load the joists. The remaining surface load is shared by the rails by transverse equilibrium. Rail and edge loads are spread between outer leg centres. Full contact at each rebate is assumed."
export const liftWarning =
  "A negative reaction indicates loss of contact. The assumed support arrangement is invalid for this configuration."
export const limits =
  "Upper frame only. Actual collapse and safe working load are unverified. Splitting, joint layout, leg buckling, sheet failure, sideways instability, creep or impact could govern earlier."

/** Distribute the clear worktop strip to actual joist centres by tributary
 * width. Apply the remaining deck load to the rails by transverse equilibrium.
 * Spread rail dead weight and edge loads over the outer support centres.
 * Shelf cases substitute the lower geometry and net panel mass. Point cases
 * retain distributed dead weight and put the whole payload on one joist. */
export function frameLoads(
  model: Model,
  payload: number,
  scenario: { kind: "shelf" } | { kind: "point"; joist: number } | { kind: "uniform" } = {
    kind: "uniform",
  },
) {
  const { t, w, fd, stations } = model.layout
  const shelf = scenario.kind === "shelf"
  const top = shelf ? model.layout.shelf : model.layout.top
  if (!top || (scenario.kind === "point" && top[scenario.joist] === undefined))
    throw new RangeError("Missing frame or joist")
  const { fl } = model
  const [length, depth] = shelf ? [fl, fd] : model.size
  const end = (length - fl) / 2
  const clear = fd - 2 * t
  const section = (t * w ** 2) / 6,
    ei = (10000 * t * w ** 3) / 12
  const gravity = 9.81
  const surface =
    ((scenario.kind === "point" ? 0 : payload) + (shelf ? model.shelfMass : model.deckMass)) *
    gravity
  // The applied load belongs to the whole panel, before distribution to either rail.
  const applied =
    scenario.kind === "point"
      ? {
          kind: "point" as const,
          force: payload * gravity,
          centre: top[scenario.joist] + t / 2,
          joist: scenario.joist + 1,
        }
      : {
          kind: "uniform" as const,
          force: payload * gravity,
          length,
          panel: shelf ? "Shelf" : "Worktop",
        }
  const joistWeight = model.joistMass * gravity
  // Subtracting the first support centre cancels the half-thickness joist offset.
  const points = top.map((x, i) => {
    const start = i === 0 ? -end : (top[i - 1] + x + t) / 2
    const finish = i === top.length - 1 ? fl + end : (top[i + 1] + x + t) / 2
    const uniformEnd = ((((surface * (finish - start)) / length) * clear) / depth + joistWeight) / 2
    // Point load acts directly at midspan. Superpose its response on the distributed dead load.
    const point = scenario.kind === "point" && scenario.joist === i ? payload * gravity : 0
    return {
      x,
      force: uniformEnd + point / 2,
      width: finish - start,
      moment: ((uniformEnd + point) * clear) / 4,
      sag: (((5 * uniformEnd) / 192 + point / 48) * clear ** 3) / ei,
    }
  })
  const joint = Math.max(...points.map((p) => p.force))
  const joistMoment = Math.max(...points.map((p) => p.moment))
  const joistSag = Math.max(...points.map((p) => p.sag))
  const rearShare = shelf ? 0.5 : (model.centre[1] - t / 2) / (fd - t)
  const shares = [1 - rearShare, rearShare]
  const rails = shares.map((share, i) => {
    const strip = surface * (share - clear / (2 * depth))
    const uniform = (strip + model.railMass * gravity) / (fl - t)
    const legs = i === 0 ? model.layout.frontStations : stations
    return continuousRail((fl - t) / (legs.length - 1), legs.length - 1, uniform, points)
  })
  const seats = rails.flatMap((r) => r.reactions)
  const seat = Math.max(...seats)
  const peakStress = Math.max(...rails.map((r) => r.moment)) / section
  const sag = Math.max(...rails.map((r) => r.midspan)) / ei
  const joistStress = joistMoment / section
  const shearStress = (1.5 * Math.max(joint, ...rails.map((r) => r.peakShear))) / (t * w)
  const bearing = seat / (t * t)
  const reactions = stations.map((x, i) => ({
    centre: (x + t / 2).toFixed(1),
    front: rails[0].reactions[model.layout.frontStations.indexOf(x)]?.toFixed(0) ?? "-",
    rear: rails[1].reactions[i].toFixed(0),
  }))
  const values = {
    [shelf ? "Shelf rail bending stress" : "Upper rail bending stress"]:
      `${peakStress.toFixed(2)} MPa`,
    "Largest rail midspan deflection": `${sag.toFixed(3)} mm`,
    "Largest joist midspan deflection": `${joistSag.toFixed(3)} mm`,
    "Joist bending stress": `${joistStress.toFixed(2)} MPa`,
    "Vertical force at one joist end": `${joint.toFixed(0)} N`,
    "Reaction at one rail seat": `${seat.toFixed(0)} N`,
    "Maximum beam shear stress": `${shearStress.toFixed(2)} MPa`,
    "Mean pressure on that seat": `${bearing.toFixed(2)} MPa`,
  }
  return {
    values,
    applied,
    points,
    joistSag,
    reactions,
    rails,
    joint,
    widestStrip: Math.max(...points.map((p) => p.width)),
    seat,
    peakStress,
    joistStress,
    sag,
    bearing,
    shearStress,
    edgeLift: Math.min(...shares) < clear / (2 * depth),
    uplift: Math.min(...seats) < 0,
  }
}

export const basis = [
  "The failure proxy is the first characteristic limit reached under increasing uniform payload, including upper frame self-weight. It cannot predict collapse of a particular bench.",
  "Assumed MGP10 limits are 17 MPa in bending, 2.6 MPa in beam shear and 10 MPa in bearing across grain. Rails are laterally restrained. Leg seats are fully supported.",
  "Assumed dry JD5 timber with adequate connection detailing. After the end-grain adjustment, the assumed characteristic lateral resistance per joist end is about 565 N. This is a modelling assumption only.",
  "The provisional working estimate assumes sustained loading. It compares 1.2 times dead load plus 1.5 times payload against 0.70 times characteristic resistance times 0.57 for duration. These are screening assumptions, without a full standards check.",
  "Sources include the Dindas LVL 10 comparison table (MGP10 column), FWPA proposed procedure PN02.1908 Part 4 (2004), equation 4 and Table 1, and EWPAA Structural Plywood & LVL Design Guide v5, Table 6-2.",
]

export const joistEndReference = 2 * 471 * 0.6
export const checks = [
  { name: "Joist end connection", key: "joint", limit: joistEndReference, unit: "N" },
  { name: "Rail bending", key: "peakStress", limit: 17, unit: "MPa" },
  { name: "Joist bending", key: "joistStress", limit: 17, unit: "MPa" },
  { name: "Beam shear", key: "shearStress", limit: 2.6, unit: "MPa" },
  { name: "Rail seat bearing", key: "bearing", limit: 10, unit: "MPa" },
] as const

type Estimate = { kg: number; mode: string } | null

/** Share trial payloads across limit searches without retaining full reaction diagrams. */
export function frameEstimates(model: Model) {
  type Trial = Pick<ReturnType<typeof frameLoads>, (typeof checks)[number]["key"] | "uplift">
  const trials = new Map<number, Trial>()
  function evaluate(kg: number) {
    const cached = trials.get(kg)
    if (cached) return cached
    const { joint, peakStress, joistStress, shearStress, bearing, uplift } = frameLoads(model, kg)
    const trial = { joint, peakStress, joistStress, shearStress, bearing, uplift }
    trials.set(kg, trial)
    return trial
  }
  const initial = frameLoads(model, 0)
  // Re-solve for each trial load. The most stressed span or seat can change
  // because self-weight and imposed load have different distributions.
  function solve(
    check: (typeof checks)[number],
    dead: number,
    live: number,
    resistance: number,
  ): Estimate {
    // Linear elasticity lets us factor all forces by dead after scaling payload.
    const limit = (check.limit * resistance) / dead
    if (initial.uplift || initial.edgeLift) return null
    if (initial[check.key] >= limit) return { kg: 0, mode: check.name }
    let low = 0,
      high = 100
    while (evaluate(high)[check.key] < limit) high *= 2
    while (high - low > 0.01) {
      const mid = (low + high) / 2
      if (evaluate(mid)[check.key] >= limit) high = mid
      else low = mid
    }
    return evaluate(high).uplift ? null : { kg: (low * dead) / live, mode: check.name }
  }
  const results = checks.map((check) => ({
    name: check.name,
    limit: `${check.unit === "N" ? Math.round(check.limit) : check.limit} ${check.unit}`,
    failure: solve(check, 1, 1, 1),
    working: solve(check, 1.2, 1.5, 0.7 * 0.57),
  }))
  function lowest(column: "failure" | "working") {
    let minimum: Estimate = null
    for (const row of results) {
      const value = row[column]
      if (value && (!minimum || value.kg < minimum.kg)) minimum = value
    }
    return minimum
  }
  const failure = lowest("failure")
  const working = lowest("working")
  function format(value: Estimate) {
    if (!value) return "Unavailable"
    return value.kg < 1 ? "Below 1 kg" : `${Math.floor(value.kg).toLocaleString("en-AU")} kg`
  }
  function describe(value: Estimate) {
    return value ? `${format(value)} · ${value.mode}` : "Unavailable · support contact uncertain"
  }
  return {
    failure,
    working,
    deadJoint: initial.joint,
    rows: results.map((row) => ({
      name: row.name,
      limit: row.limit,
      failure: format(row.failure),
      working: format(row.working),
      governsFailure: !!failure && row.failure === failure,
      governsWorking: !!working && row.working === working,
    })),
    note:
      "Each row assumes the other components hold. Bold values govern each column. Higher figures are for comparison only." +
      (results.some((row) => !row.failure || !row.working)
        ? " Unavailable means support contact is uncertain."
        : ""),
    values: {
      "First modelled failure limit": describe(failure),
      "Provisional working payload": describe(working),
    },
  }
}
