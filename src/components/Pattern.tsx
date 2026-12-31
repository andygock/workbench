import type { CSSProperties } from "react"
import { colours, size } from "../cutting/patterns.ts"
import type { Layout, Rect } from "../cutting/stock.ts"
import shared from "../styles/shared.module.css"
import s from "./Pattern.module.css"

const key = (r: Rect) => `${r.x}-${r.y}`
function position(r: Rect, stock: Rect): CSSProperties {
  return {
    left: `${(100 * r.x) / stock.length}%`,
    top: `${(100 * r.y) / stock.width}%`,
    width: `${(100 * r.length) / stock.length}%`,
    height: `${(100 * r.width) / stock.width}%`,
  }
}

/** Draw the cuts and waste for one repeated stock layout. */
export function Pattern({
  layout,
  count,
  board,
}: {
  layout: Layout
  count: number
  board: boolean
}) {
  const { stock, cuts, offcuts, saw } = layout
  const labels = new Map<string, { colour: string; count: number }>()
  for (const cut of cuts) {
    const name = `${cut.name} · ${size(cut, board)}`
    labels.set(name, { colour: colours[cut.name], count: (labels.get(name)?.count ?? 0) + 1 })
  }
  const loss =
    100 * (1 - cuts.reduce((sum, r) => sum + r.length * r.width, 0) / (stock.length * stock.width))
  return (
    <figure className={s.pattern}>
      <figcaption className={shared.planHeading}>
        <strong>
          {count} × {board ? layout.product.name : `${size(stock, false)} mm`}
        </strong>
        <span className={shared.planDetail}>{loss.toFixed(2)}% loss</span>
      </figcaption>
      <div className={`${shared.scrap} ${s.stock}`} data-board={board} aria-hidden="true">
        {cuts.map((c) => (
          <div
            key={key(c)}
            className={s.blank}
            title={`${c.name} · ${size(c, board)} mm`}
            style={{ ...position(c, stock), backgroundColor: colours[c.name] }}
          >
            <span>{size(c, board)}</span>
          </div>
        ))}
        {saw.map((r) => (
          <div className={s.saw} key={key(r)} style={position(r, stock)} />
        ))}
      </div>
      <div className={shared.legend}>
        {[...labels].map(([label, { colour, count }]) => (
          <span key={label}>
            <i style={{ backgroundColor: colour }} />
            {count > 1 && `${count} × `}
            {label}
          </span>
        ))}
        {offcuts.length > 0 && (
          <span>
            <i className={shared.scrap} />
            Offcut{offcuts.length > 1 ? "s" : ""} · {offcuts.map((r) => size(r, board)).join(", ")}
          </span>
        )}
      </div>
    </figure>
  )
}
