import type { frameLoads } from "../design/frameLoads.ts"
import type { Model } from "../design/workbench.ts"
import { appliedView, reactionViews } from "../drawings/reactions.ts"
import { Diagram } from "./Diagram.tsx"
import s from "./LoadCalculator.module.css"

/** Keep both elevations aligned to the same physical left end of the frame. */
export function ReactionDiagram({
  model,
  loads,
}: {
  model: Model
  loads: ReturnType<typeof frameLoads>
}) {
  const applied = appliedView(model, loads.applied)
  return (
    <div className={s.reactions}>
      <h4>Applied payload · whole panel</h4>
      <Diagram view={applied.view} title={applied.title} />
      <p>
        Rail reactions include self-weight. ↑ Compression · ↓ Uplift. Reaction arrows share one
        scale. Heavier arrows mark the largest reaction.
      </p>
      {reactionViews(model, loads.rails).map(({ name, title, view }) => (
        <div key={name}>
          <h4>{name}</h4>
          <Diagram title={title} view={view} />
        </div>
      ))}
    </div>
  )
}
