import { RotateCcw } from "lucide-react"
import { useRef } from "react"
import { defaultPrices, type Prices } from "../cutting/stock.ts"
import { panelKeys, panelLength, panelName, panels } from "../design/panels.ts"
import { type Section, sections } from "../design/workbench.ts"
import shared from "../styles/shared.module.css"
import { money } from "../utils/money.ts"
import { Field } from "./Field.tsx"
import styles from "./PriceEditor.module.css"

/** Apply valid rate edits immediately so the estimate stays in sync. */
export function PriceEditor({
  prices,
  setPrices,
}: {
  prices: Prices
  setPrices: (prices: Prices) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  function rate(key: keyof Prices, label: string, unit: string) {
    return (
      <Field
        key={key}
        label={label}
        unit={unit}
        value={(prices[key] ?? defaultPrices[key]) / 100}
        step={0.01}
        onChange={(value) => setPrices({ ...prices, [key]: Math.round(value * 100) })}
      />
    )
  }
  return (
    <>
      <button
        type="button"
        className={styles.action}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        Edit prices
      </button>
      <dialog ref={dialog} className={styles.dialog} aria-labelledby="price-title">
        <h2 id="price-title">Edit prices (AUD)</h2>
        <div className={shared.inputs}>
          {(Object.keys(sections) as Section[]).map((key) => rate(key, `${key} mm`, "$/m"))}
          <h3>STRUCTAflor General Purpose MR particleboard</h3>
          {panelKeys.map((key) => {
            const area = (panelLength * panels[key].width) / 1_000_000
            const price = (prices[key] ?? defaultPrices[key]) / 100
            return (
              <div className={styles.sheet} key={key}>
                {rate(key, panelName(key), "$/sheet")}
                <span>({money(price / area)}/m²)</span>
              </div>
            )
          })}
        </div>
        <div className={styles.actions}>
          <button type="button" className={styles.action} onClick={() => setPrices({})}>
            <RotateCcw /> Reset all prices
          </button>
          <button type="button" className={styles.action} onClick={() => dialog.current?.close()}>
            Done
          </button>
        </div>
      </dialog>
    </>
  )
}
