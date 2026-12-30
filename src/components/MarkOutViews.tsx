import type { Model } from "../design/workbench.ts"
import { frameDrawing } from "../drawings/frameDrawing.ts"
import { joistPlans, sideView, topView } from "../drawings/markout.ts"
import shared from "../styles/shared.module.css"
import { Diagram } from "./Diagram.tsx"
import { LegPositions } from "./LegPositions.tsx"
import { Marks } from "./Marks.tsx"

/** Combine the workshop elevations, joist plans and assembled frame drawings. */
export default function MarkOutViews({ model }: { model: Model }) {
  return (
    <>
      <LegPositions model={model} />
      <div className={shared.markout}>
        <h3>Right side · Rail heights from the foot</h3>
        <Diagram
          title="Right elevation with rail heights and leg positions"
          view={sideView(model)}
        />
      </div>
      {joistPlans(model).map((plan) => (
        <div className={shared.markout} key={plan.title}>
          <h3>{plan.title} joists · Plan view</h3>
          <p>
            Measure from the left frame end. Mark each left edge, then measure {model.layout.t} mm
            to the right. The final joist sits inside the right leg. Short blocks show the legs.
          </p>
          <Diagram
            title={`${plan.title} joist offsets from the left end`}
            view={topView(model, plan.positions)}
          />
          <Marks positions={plan.positions} t={model.layout.t} />
        </div>
      ))}
      <div className={shared.markout}>
        <h3>Assembled frame · Front right</h3>
        <Diagram title="Joist layout" view={frameDrawing(model.parts, false, 99)} />
        <h3>Assembled frame · Rear left</h3>
        <Diagram title="Rail and leg joints" view={frameDrawing(model.parts, true, 91)} />
      </div>
    </>
  )
}
