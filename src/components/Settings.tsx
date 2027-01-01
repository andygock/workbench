import {
  Braces,
  ChevronDown,
  Layers,
  Minus,
  PanelBottom,
  Plus,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react"
import { type Panel, panelKeys, panelName } from "../design/panels.ts"
import {
  type Model,
  minimumHeight,
  type Parameters,
  type Section,
  sections,
  setShelf,
} from "../design/workbench.ts"
import shared from "../styles/shared.module.css"
import { Field } from "./Field.tsx"
import s from "./Settings.module.css"
/** Edit bench dimensions and display the resulting clearances. */
export function Settings({
  p,
  set,
  opening,
  reset,
}: {
  reset: () => void
  opening: Model["opening"]
  p: Parameters
  set: (next: Parameters) => void
}) {
  function field(key: keyof Parameters, label: string, min: number, max: number) {
    return (
      <Field
        label={label}
        value={Number(p[key])}
        min={min}
        max={max}
        onChange={(n) => set({ ...p, [key]: n })}
      />
    )
  }
  return (
    <aside className={s.settings}>
      <ParameterHeading reset={reset} />
      <section>
        <h3>Dimensions</h3>
        {field("length", "Length", 1200, 4800)}
        {field("depth", "Depth", Math.max(500, p.front + p.rear + 400), 1500)}
        {field("height", "Height", minimumHeight(p), 1300)}
        <div className={shared.row}>
          {p.shelf ? "Shelf opening height" : "Floor opening height"}
          <span>{opening.height} mm</span>
        </div>
        <div className={shared.row}>
          {opening.bays > 1 ? "Clear width per front bay" : "Clear front width"}
          <span>{+opening.width.toFixed(1)} mm</span>
        </div>
      </section>
      <section>
        <h3>Frame</h3>
        <div className={shared.row}>
          {p.openFront ? "Rear centre legs" : "Centre leg pairs"}
          <div className={`${shared.control} ${s.counter}`}>
            <button
              type="button"
              title={p.openFront ? "Remove rear leg" : "Remove leg pair"}
              disabled={!p.pairs}
              onClick={() => set({ ...p, pairs: p.pairs - 1 })}
            >
              <Minus />
            </button>
            {p.pairs}
            <button
              type="button"
              title={p.openFront ? "Add rear leg" : "Add leg pair"}
              disabled={p.pairs >= 4}
              onClick={() => set({ ...p, pairs: p.pairs + 1 })}
            >
              <Plus />
            </button>
          </div>
        </div>
        <label className={`${shared.formRow} ${s.toggle}`}>
          Omit front centre legs
          <input
            type="checkbox"
            role="switch"
            aria-checked={p.openFront}
            checked={p.openFront}
            onChange={() => set({ ...p, openFront: !p.openFront })}
          />
        </label>
        <label className={shared.row}>
          Timber section
          <select
            value={p.section}
            onChange={(e) => set({ ...p, section: e.target.value as Section })}
          >
            {Object.keys(sections).map((size) => (
              <option key={size} value={size}>
                {size} mm
              </option>
            ))}
          </select>
        </label>
        {(["panel", "shelfPanel"] as const).map(
          (key) =>
            (key === "panel" || p.shelf) && (
              <label key={key} className={s.flooring}>
                {key === "panel" ? "Worktop panel" : "Lower shelf panel"}
                <select
                  value={p[key]}
                  onChange={(e) => set({ ...p, [key]: e.target.value as Panel })}
                >
                  {panelKeys.map((option) => (
                    <option key={option} value={option}>
                      {panelName(option)}
                    </option>
                  ))}
                </select>
              </label>
            ),
        )}
      </section>
      <section>
        <h3>Components</h3>
        {(["shelf", "braces"] as const).map((key) => (
          <label className={`${shared.formRow} ${s.toggle}`} key={key}>
            {key === "shelf" ? <PanelBottom /> : <Braces />}
            {key === "shelf" ? "Lower shelf" : "Diagonal braces"}
            <input
              type="checkbox"
              role="switch"
              aria-checked={p[key]}
              checked={p[key]}
              onChange={() =>
                set(key === "shelf" ? setShelf(p, !p.shelf) : { ...p, braces: !p.braces })
              }
            />
          </label>
        ))}
        {(["ownWorktop", "ownShelf"] as const).map(
          (key) =>
            (key === "ownWorktop" || p.shelf) && (
              <label key={key} className={`${shared.formRow} ${s.toggle}`}>
                <Layers />
                {key === "ownWorktop" ? "Use own worktop" : "Use own shelf panel"}
                <input
                  type="checkbox"
                  role="switch"
                  aria-checked={p[key]}
                  checked={p[key]}
                  onChange={() => set({ ...p, [key]: !p[key] })}
                />
              </label>
            ),
        )}
        {p.shelf && field("shelfTop", "Shelf height", 130, p.height - 310)}
      </section>
      <details>
        <summary className={shared.sectionTitle}>
          Overhangs
          <ChevronDown />
        </summary>
        {field("front", "Front", 0, Math.min(300, p.depth - p.rear - 400))}
        {field("rear", "Rear", 0, Math.min(300, p.depth - p.front - 400))}
        {field("end", "Each end", 0, 200)}
      </details>
      <details>
        <summary className={shared.sectionTitle}>
          Joist spacing
          <ChevronDown />
        </summary>
        {field("topSpacing", "Top maximum", 150, 900)}
        {p.shelf && field("shelfSpacing", "Shelf maximum", 150, 900)}
      </details>
    </aside>
  )
}

/** Shared reset action for the active design. */
export function ParameterHeading({ reset }: { reset: () => void }) {
  return (
    <div className={`${shared.bar} ${s.heading}`}>
      <SlidersHorizontal size={18} />
      Parameters
      <button
        type="button"
        title="Reset all settings and prices to current defaults"
        onClick={reset}
      >
        <RotateCcw size={16} />
        Reset
      </button>
    </div>
  )
}
