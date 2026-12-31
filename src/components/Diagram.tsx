import type { Drawing } from "../drawings/markout.ts"
import s from "./Diagram.module.css"
/** Render workshop drawing primitives for mark-out plans and rail reactions. */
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
                strokeWidth={e.weight ?? 0.2}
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
