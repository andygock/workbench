import s from "./App.module.css"
import {
  type Drawing,
  datum,
  frontView,
  type Model,
  positionColumns,
  positionRows,
  spanNote,
} from "./markout.ts"

/** Render the same dimensioned drawing used in the workshop report. */
export function Diagram({ view, title }: { view: Drawing; title: string }) {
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
/** Show cumulative marks from the left frame edge. */
export function Marks({ positions, t }: { positions: number[]; t: number }) {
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
      <h3>
        {model.frontSpan !== model.pitch ? "Rear legs viewed from front" : "Front · Leg pairs"}
      </h3>
      <p>{datum}</p>
      <Diagram title="Front elevation with leg marks and centre spans" view={frontView(model)} />
      <p>{spanNote(model)}</p>
      <Marks positions={model.layout.stations} t={model.layout.t} />
    </div>
  )
}
