import { ChevronDown, RotateCcw, Scissors } from "lucide-react"
import type { Configuration } from "../app/config.ts"
import type { estimate } from "../cutting/stock.ts"
import shared from "../styles/shared.module.css"
import { money } from "../utils/money.ts"
import { Field } from "./Field.tsx"
/** List purchases and allow local catalogue price overrides. */
export function CostEstimate({
  config,
  cost,
  total,
  joinWarning,
  onPlan,
  setPrices,
}: {
  config: Configuration
  cost: ReturnType<typeof estimate>
  total: string
  joinWarning: string
  onPlan: () => void
  setPrices: (prices: Configuration["prices"]) => void
}) {
  const { p, stock, prices } = config
  const purchases = cost.rows.filter((row) => row.quantity > 0)
  return (
    <>
      <p>
        Bunnings Australia · MGP10 H2 Blue Pine and 19 mm Yellow Tongue. Prices in AUD checked 30
        December 2026. Local prices and availability may vary.
      </p>
      {cost.joins && <p className={shared.warning}>{joinWarning}</p>}
      <div className={shared.scroll}>
        <table>
          <thead>
            <tr>
              <th>Stock</th>
              <th>Qty</th>
              <th>Each</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {purchases.map((row) => (
              <tr key={row.id}>
                <td>
                  <a href={row.url} target="_blank" rel="noreferrer">
                    {row.name}
                  </a>
                </td>
                <td>{row.quantity}</td>
                <td>{money(row.cents / 100)}</td>
                <td>{money((row.quantity * row.cents) / 100)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={3}>Estimated materials</th>
              <th>{total}</th>
            </tr>
          </tfoot>
        </table>
      </div>
      <p>
        Includes {stock.kerf} mm saw kerf. Excludes end trimming, fasteners, finishes, labour and
        delivery.
        {p.ownSheets && " Sheet stock supplied by you is excluded."}
      </p>
      <button className={shared.planLink} type="button" onClick={onPlan}>
        <Scissors />
        View cutting plan and material loss
      </button>
      <details className={shared.breakdown}>
        <summary>
          Edit Bunnings prices
          <ChevronDown />
        </summary>
        <div className={shared.inputs}>
          {cost.rows.map((row) => (
            <Field
              key={row.id}
              label={row.name}
              value={row.cents / 100}
              unit="$/ea"
              step={0.01}
              onChange={(n) => setPrices({ ...prices, [row.id]: Math.round(n * 100) })}
            />
          ))}
        </div>
        <button type="button" onClick={() => setPrices({})}>
          <RotateCcw />
          Reset all prices
        </button>
      </details>
    </>
  )
}
