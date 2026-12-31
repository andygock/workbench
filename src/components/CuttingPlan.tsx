import { patterns } from "../cutting/patterns.ts"
import type { estimate } from "../cutting/stock.ts"
import shared from "../styles/shared.module.css"
import s from "./CuttingPlan.module.css"
import { Pattern } from "./Pattern.tsx"

type Result = ReturnType<typeof estimate>

const mm = (n: number) => Number(n.toFixed(2))

/** Report blank losses separately because lengths and sheet areas have different units. */
export default function CuttingPlan({ result, kerf }: { result: Result; kerf: number }) {
  return (
    <>
      <div className={`${shared.legend} ${s.key}`}>
        <span>
          <i className={s.kerf} />
          {kerf} mm saw kerf
        </span>
        <span>
          <i className={shared.scrap} />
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
            <h3 className={shared.planHeading}>
              {board ? "Particleboard flooring" : "Timber"} · {layouts.length}{" "}
              {board ? "sheet" : "length"}
              {layouts.length !== 1 && "s"}
              <strong>{percent.toFixed(2)}% loss</strong>
            </h3>
            <div className={`${shared.planDetail} ${s.totals}`}>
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
        excludes machining inside each blank, including notches and angled ends.
        {result.sheetPlan.length > 0 && " Crosscut sheets before ripping to width."}
      </p>
    </>
  )
}
