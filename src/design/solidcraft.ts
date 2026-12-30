import type template from "./solidcraft.json"
import { type Parameters, workbench } from "./workbench.ts"

/** Seed component placements to avoid marking the file as modified on opening.
 * Feature IDs refer to patterns in solidcraft.json, whose equations handle later CAD edits.
 */
export function placePatterns(design: typeof template, p: Parameters) {
  const { layout, pitch, fl, frontSpan } = workbench.build(p)
  const { stations, frontStations, t } = layout
  function pattern(id: number, copies: number, spacing: number) {
    const feature = design.features.find((f) => f.id === id)
    const seed = design.occurrences.find((o) => o.component === feature?.components?.[0])
    if (!feature?.occurrences || !seed) throw new Error(`Missing SolidCraft pattern ${id}`)
    const ids: number[] = feature.occurrences
    for (let i = 1; i <= copies; i++) {
      const copy = structuredClone(seed)
      copy.id = design.next_id++
      copy.name = seed.name.replace(/:1$/, `:${i + 1}`)
      // Match the kernel's multiplication order to avoid tiny transform changes on load.
      copy.transform[3][0] = i * spacing
      design.occurrences.push(copy)
      ids.push(copy.id)
    }
  }
  function joists(first: number, last: number, count: number, max: number) {
    const spacing = pitch / Math.ceil(pitch / max)
    // In tight bays the end member seeds a reverse pattern. Below two timber
    // thicknesses the intermediate joists in earlier bays also align with this end.
    const inset = spacing < 2 * t
    const run = pitch - 2 * t
    const intervals = Math.ceil(run / max)
    const reverse = inset ? p.pairs : spacing < 3 * t ? intervals - 1 : 0
    pattern(first, count - 2 - reverse, inset ? pitch : spacing)
    pattern(last, reverse, inset ? -pitch : -run / intervals)
  }
  pattern(246, stations.length - 1, pitch)
  pattern(313, frontStations.length - 1, frontSpan)
  if (p.braces && p.pairs > 0) pattern(257, 1, fl - (pitch + t))
  joists(270, 314, layout.top.length, p.topSpacing)
  if (layout.shelf) joists(279, 315, layout.shelf.length, p.shelfSpacing)
}
