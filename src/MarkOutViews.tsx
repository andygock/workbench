import s from "./App.module.css"
import { frameDrawing } from "./frameDrawing.ts"
import { Diagram, LegPositions, Marks } from "./LegPositions.tsx"
import { joistPlans, type Model, sideView, topView } from "./markout.ts"

/** Combine the workshop elevations, joist plans and assembled frame drawings. */
export default function MarkOutViews({ model }: { model: Model }) {
  return (
    <>
      <LegPositions model={model} />
      <div className={s.markout}>
        <h3>Right side · Rail heights from the foot</h3>
        <Diagram
          title="Right elevation with rail heights and leg positions"
          view={sideView(model)}
        />
      </div>
      {joistPlans(model).map((plan) => (
        <div className={s.markout} key={plan.title}>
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
      <div className={s.markout}>
        <h3>Assembled frame · Front right</h3>
        <Diagram title="Joist layout" view={frameDrawing(model.parts, false, 99)} />
        <h3>Assembled frame · Rear left</h3>
        <Diagram title="Rail and leg joints" view={frameDrawing(model.parts, true, 91)} />
      </div>
    </>
  )
}
