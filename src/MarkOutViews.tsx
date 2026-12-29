import s from "./App.module.css"
import { frameDrawing } from "./frameDrawing.ts"
import {
  type Drawing,
  datum,
  frontView,
  joistPlans,
  type Model,
  positionColumns,
  positionRows,
  sideView,
  spanNote,
  topView,
} from "./markout.ts"

function Diagram({ view, title }: { view: Drawing; title: string }) {
  return (
    <div className={s.diagram}>
      <svg viewBox={`0 0 178 ${view.height}`} role="img" aria-label={title}>
        <title>{title}</title>
        {view.elements.map((e) => {
          if (e.kind === "shape")
            return (
              <polygon
                key={JSON.stringify(e.points)}
                points={e.points.join(" ")}
                fill="white"
                stroke="#273841"
                strokeWidth={0.23}
              />
            )
          if (e.kind === "line")
            return (
              <line
                key={`${e.from}-${e.to}`}
                x1={e.from[0]}
                y1={e.from[1]}
                x2={e.to[0]}
                y2={e.to[1]}
                stroke={e.colour}
                strokeWidth={0.2}
              />
            )
          return (
            <text
              key={`${e.at}-${e.value}`}
              transform={`translate(${e.at.join(" ")}) rotate(${e.vertical ? -90 : 0})`}
              textAnchor={e.align === "center" ? "middle" : e.align === "left" ? "start" : "end"}
              fontSize={2.85}
              fontWeight="600"
              fill={e.colour}
            >
              {e.value}
            </text>
          )
        })}
      </svg>
    </div>
  )
}
function Marks({ positions, t }: { positions: number[]; t: number }) {
  return (
    <table className={s.marks}>
      <thead>
        <tr>
          {positionColumns.map((column) => (
            <th key={column}>{column}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {positionRows(positions, t).map((row) => (
          <tr key={row[0]}>
            {row.map((cell, i) => (
              <td key={positionColumns[i]}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Display the load model's centre span beside actual leg face positions. */
export function LegPositions({ model }: { model: Model }) {
  return (
    <div className={s.markout}>
      <h3>Front · Leg pairs</h3>
      <p>{datum}</p>
      <Diagram title="Front elevation with leg marks and centre spans" view={frontView(model)} />
      <p>{spanNote(model)}</p>
      <Marks positions={model.layout.stations} t={model.layout.t} />
    </div>
  )
}
export function MarkOutViews({ model }: { model: Model }) {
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
