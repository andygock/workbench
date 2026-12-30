import type { Configuration } from "../app/config.ts"
import type { estimate } from "../cutting/stock.ts"
import { lengths } from "../cutting/stock.ts"
import shared from "../styles/shared.module.css"
import { Field } from "./Field.tsx"
import s from "./StockControls.module.css"
/** Keep stock options and loss figures consistent across both purchasing tabs. */
export function StockControls({
  stock,
  setStock,
  ownSheets,
  cost,
}: {
  stock: Configuration["stock"]
  setStock: (stock: Configuration["stock"]) => void
  ownSheets: boolean
  cost: ReturnType<typeof estimate>
}) {
  return (
    <>
      <div className={s.stockControls}>
        <fieldset>
          <legend>Available timber lengths</legend>
          <div>
            {lengths.map((length) => (
              <label key={length}>
                <input
                  type="checkbox"
                  checked={stock.lengths.includes(length)}
                  onChange={(e) =>
                    setStock({
                      ...stock,
                      lengths: e.target.checked
                        ? [...stock.lengths, length]
                        : stock.lengths.filter((l) => l !== length),
                    })
                  }
                />
                {(length / 1000).toFixed(1)} m
              </label>
            ))}
          </div>
        </fieldset>
        <Field
          label="Saw kerf"
          value={stock.kerf}
          min={0}
          max={10}
          step={0.1}
          onChange={(kerf) => setStock({ ...stock, kerf })}
        />
      </div>
      {cost.loss.overall !== null && (
        <div className={s.lossSummary}>
          <strong>{cost.loss.overall.toFixed(2)}% total loss by volume</strong>
          <span>Timber {cost.loss.timber.percent.toFixed(2)}%</span>
          {!ownSheets && <span>Sheets {cost.loss.sheets.percent.toFixed(2)}%</span>}
        </div>
      )}
      {cost.error && (
        <p role="alert" className={shared.warning}>
          {cost.error}
        </p>
      )}
    </>
  )
}
