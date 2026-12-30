import { useState } from "react"
import shared from "../styles/shared.module.css"
import s from "./Field.module.css"

/** Keep incomplete numeric edits local until the input satisfies its constraints. */
export function Field({
  label,
  value,
  min = 0,
  max = 10000,
  unit = "mm",
  step = 1,
  onChange,
}: {
  label: string
  value: number
  min?: number
  max?: number
  unit?: string
  step?: number
  onChange: (n: number) => void
}) {
  const [draft, setDraft] = useState<string>()
  const invalid =
    draft !== undefined &&
    (!draft ||
      +draft < min ||
      +draft > max ||
      !Number.isFinite(+draft) ||
      Math.abs(+draft / step - Math.round(+draft / step)) > 0.00001)
  return (
    <label className={`${shared.formRow} ${s.field}`}>
      {label}
      <span className={shared.control}>
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={draft ?? value}
          aria-invalid={invalid}
          onChange={(e) => {
            const el = e.currentTarget
            setDraft(el.value)
            if (el.value && el.validity.valid) onChange(+el.value)
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur()
          }}
          onBlur={() => setDraft(undefined)}
        />
        {unit}
      </span>
      {invalid && (
        <small>
          Enter {min}–{max} {unit}
        </small>
      )}
    </label>
  )
}
