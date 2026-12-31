import { checks, frameLoads } from "./frameLoads.ts"
import { type Model, type Parameters, sections, workbench } from "./workbench.ts"

/** Rank actual member demands against the same unfactored reference limits as the upper frame.
 * Keep ties so symmetric rails and repeated joists remain selectable together. */
export function criticalMembers(
  model: Model,
  loads: ReturnType<typeof frameLoads>,
  level: "Top" | "Shelf",
) {
  const { t, w } = model.layout
  const [connection, bending, joistBending, shear, bearing] = checks
  const candidates = model.members
    .flatMap<{ id: number; check: (typeof checks)[number]; demand: number }>(
      ({ cut, index }, id) => {
        const point = loads.points[index]
        const rail = loads.rails[index]
        const stress = (moment: number) => (6 * moment) / (t * w * w)
        const shearStress = (force: number) => (1.5 * force) / (t * w)
        if (cut.name === `${level} joist`)
          return [
            { id, check: connection, demand: point.force },
            { id, check: joistBending, demand: stress(point.moment) },
            { id, check: shear, demand: shearStress(point.force) },
          ]
        if (cut.name === `${level} rail`)
          return [
            { id, check: bending, demand: stress(rail.moment) },
            { id, check: shear, demand: shearStress(rail.peakShear) },
            { id, check: bearing, demand: Math.max(...rail.reactions) / (t * t) },
          ]
        return []
      },
    )
    .map((c) => ({ ...c, ratio: c.demand / c.check.limit }))
    .sort((a, b) => b.ratio - a.ratio)
  const peak = candidates[0]
  return {
    mode: peak.check.name,
    indices: candidates
      .filter((c) => c.check === peak.check && Math.abs(c.ratio - peak.ratio) < 1e-9)
      .map((c) => c.id),
  }
}

/** Change one input at a time, rebuilding self-weight and all support positions. */
export function comparisons(p: Parameters, payload: number) {
  const variants: [string, Partial<Parameters>][] = [["Current", {}]]
  for (const section of Object.keys(sections) as Parameters["section"][])
    if (section !== p.section) variants.push([`${section} mm`, { section }])
  for (const pairs of [p.pairs - 1, p.pairs + 1])
    if (pairs >= 0 && pairs <= 4)
      variants.push([pairs + (p.openFront ? " rear centre legs" : " centre pairs"), { pairs }])
  for (const topSpacing of [p.topSpacing - 100, p.topSpacing + 100])
    if (topSpacing >= 150 && topSpacing <= 900)
      variants.push([`Spacing ≤ ${topSpacing} mm`, { topSpacing }])
  return variants.map(([name, change]) => {
    const model = workbench.build({ ...p, ...change })
    const loads = frameLoads(model, payload)
    return {
      name,
      clash: model.braceClash,
      valid: !loads.uplift && !loads.edgeLift,
      sag: loads.sag,
      stress: loads.peakStress,
      joint: loads.joint,
    }
  })
}
