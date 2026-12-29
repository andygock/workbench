import type { CSSProperties } from "react"
import s from "./CuttingPlan.module.css"
import type { estimate, Layout, Rect } from "./stock.ts"

type Result = ReturnType<typeof estimate>
const colours: Record<string, string> = {
  Leg: "#a9d7f7",
  "Top rail": "#a5decb",
  "Shelf rail": "#c2e6a0",
  "Top joist": "#f7ce88",
  "Shelf joist": "#e8c4f5",
  "Rear brace": "#f8b5ad",
  "End brace": "#bfc5fc",
  Worktop: "#a5decb",
  Shelf: "#a9d7f7",
}
const mm = (n: number) => Number(n.toFixed(2))
const size = (r: Rect, board: boolean) =>
  board ? `${mm(r.length)} × ${mm(r.width)}` : `${mm(r.length)}`
const key = (r: Rect) => `${r.x}-${r.y}`
function position(r: Rect, stock: Rect): CSSProperties {
  return {
    left: `${(100 * r.x) / stock.length}%`,
    top: `${(100 * r.y) / stock.width}%`,
    width: `${(100 * r.length) / stock.length}%`,
    height: `${(100 * r.width) / stock.width}%`,
  }
}

/** Group identical boards so each drawing can be repeated the indicated number of times. */
function patterns(items: Layout[]) {
  const groups = new Map<string, { layout: Layout; count: number }>()
  for (const layout of items) {
    const id = JSON.stringify([layout.product.id, layout.cuts])
    const group = groups.get(id)
    if (group) group.count++
    else groups.set(id, { layout, count: 1 })
  }
  return [...groups.entries()]
}

function Pattern({ layout, count, board }: { layout: Layout; count: number; board: boolean }) {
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
      <figcaption>
        <strong>
          {count} × {size(stock, board)} mm
        </strong>
        <span>{loss.toFixed(2)}% loss</span>
      </figcaption>
      <div className={s.stock} data-board={board} aria-hidden="true">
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
      <div className={s.labels}>
        {[...labels].map(([label, { colour, count }]) => (
          <span key={label}>
            <i style={{ backgroundColor: colour }} />
            {count > 1 && `${count} × `}
            {label}
          </span>
        ))}
        {offcuts.length > 0 && (
          <span>
            <i className={s.scrap} />
            Offcut{offcuts.length > 1 ? "s" : ""} · {offcuts.map((r) => size(r, board)).join(", ")}
          </span>
        )}
      </div>
    </figure>
  )
}

/** Report blank losses separately because lengths and sheet areas have different units. */
export function CuttingPlan({ result, kerf }: { result: Result; kerf: number }) {
  return (
    <>
      <div className={s.key}>
        <span>
          <i />
          {kerf} mm saw kerf
        </span>
        <span>
          <i className={s.scrap} />
          Offcut
        </span>
        All sizes in mm. Repeat each pattern as shown.
      </div>
      {(["timber", "sheets"] as const).map((kind) => {
        const board = kind === "sheets"
        const layouts = board ? result.sheetPlan : result.timberPlan
        if (!layouts.length) return null
        const { purchased, saw, offcuts, percent } = result.loss[kind]
        const quantity = (n: number) => (board ? `${+(n / 1e6).toFixed(4)} m²` : `${mm(n)} mm`)
        return (
          <div className={s.group} key={kind}>
            <h3>
              {board ? "Yellow Tongue" : "Timber"} · {layouts.length} {board ? "sheet" : "length"}
              {layouts.length !== 1 && "s"}
              <strong>{percent.toFixed(2)}% loss</strong>
            </h3>
            <div className={s.totals}>
              Purchased {quantity(purchased)} · Kerf {quantity(saw)} · Offcuts {quantity(offcuts)}
            </div>
            {patterns(layouts).map(([id, pattern]) => (
              <Pattern key={id} {...pattern} board={board} />
            ))}
          </div>
        )
      })}
      <p>
        Loss includes saw kerf and remaining offcuts as a percentage of purchased length or area. It
        excludes machining inside each blank, including notches and angled ends. Crosscut sheets
        before ripping to width.
      </p>
    </>
  )
}
