import { Scissors } from "lucide-react"
import type { Configuration } from "../app/config.ts"
import type { estimate } from "../cutting/stock.ts"
import { shelvingNote } from "../design/shelving.ts"
import { supplyNote } from "../design/workbench.ts"
import shared from "../styles/shared.module.css"
import { money } from "../utils/money.ts"
import { PriceEditor } from "./PriceEditor.tsx"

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
      <PriceEditor prices={prices} setPrices={setPrices} />
      {cost.joins && (
        <p role="alert" className={shared.warning}>
          {joinWarning}
        </p>
      )}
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
                <td>{row.name}</td>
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
        Timber and sheets only. Includes {stock.kerf} mm saw kerf. Excludes end trimming, finishes,
        labour and delivery. {"bay" in p ? shelvingNote : supplyNote(p)}
      </p>
      <button className={shared.planLink} type="button" onClick={onPlan}>
        <Scissors />
        View cutting plan and material loss
      </button>
    </>
  )
}
