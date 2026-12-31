import { strToU8, zipSync } from "fflate"
import { panels } from "../design/panels.ts"
import template from "../design/solidcraft.json" with { type: "json" }
import { placePatterns } from "../design/solidcraft.ts"
import { type Parameters, sections } from "../design/workbench.ts"

/** Package the editable timeline without cached bodies or previews so SolidCraft rebuilds on open. */
export function solidcraft(p: Parameters, payload: number) {
  const { w, t } = sections[p.section]
  const inputs: Record<string, number> = {
    TopDeck: panels[p.panel].thickness,
    ShelfDeck: panels[p.shelfPanel].thickness,
    L: p.length,
    D: p.depth,
    H: p.height,
    W: w,
    T: t,
    CentreLegPairs: p.pairs,
    FrontCentreLegsOn: Number(!p.openFront),
    ShelfOn: Number(p.shelf),
    BracesOn: Number(p.braces),
    ShelfTop: p.shelfTop,
    FrontOH: p.front,
    RearOH: p.rear,
    EndOH: p.end,
    TopMaxSpacing: p.topSpacing,
    ShelfMaxSpacing: p.shelfSpacing,
    TestPayload: payload,
  }
  // Body names also appear as pattern references and appearance keys.
  const design: typeof template = JSON.parse(
    JSON.stringify(template)
      .replaceAll("TopTongue", panels[p.panel].tongue)
      .replaceAll("ShelfTongue", panels[p.shelfPanel].tongue),
  )
  for (const param of design.params) {
    if (Object.hasOwn(inputs, param.name)) param.expr = String(inputs[param.name])
  }
  // Store the active configuration as well as the expressions. Rules govern subsequent CAD edits.
  const { columns, rows, rules } = design.configs
  rows[0].cells = columns.map((column) => {
    if (column.param) return String(inputs[column.param])
    const rule = rules.find(
      ({ effect, condition }) =>
        effect.feature === column.suppress &&
        condition.parameter &&
        condition.expression === String(inputs[condition.parameter]),
    )
    const feature = design.features.find((f) => f.id === column.suppress)
    if (!feature || rule?.effect.value === undefined)
      throw new Error("Missing SolidCraft suppression rule")
    feature.suppressed = rule.effect.value
    return String(feature.suppressed)
  })
  placePatterns(design, p)
  return zipSync({
    "container.json": strToU8(JSON.stringify({ format: "solidcraft-container/1" })),
    "document.json": strToU8(JSON.stringify(design)),
  })
}
