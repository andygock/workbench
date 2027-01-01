import { type Panel, panelKeys, panelName } from "../design/panels.ts"
import {
  type ShelvingModel,
  type ShelvingParameters,
  shelfLimits,
  shelvingNote,
} from "../design/shelving.ts"
import { type Section, sections } from "../design/workbench.ts"
import shared from "../styles/shared.module.css"
import { Field } from "./Field.tsx"
import s from "./Settings.module.css"
import { ParameterHeading } from "./Settings.tsx"

/** Edit the CAD inputs and show the resulting spacing between levels. */
export function ShelfSettings({
  p,
  model,
  set,
  reset,
}: {
  p: ShelvingParameters
  model: ShelvingModel
  set: (next: ShelvingParameters) => void
  reset: () => void
}) {
  function field(key: keyof typeof shelfLimits, label: string) {
    const [min, max] = shelfLimits[key]
    return (
      <Field
        label={label}
        value={p[key]}
        min={min}
        max={max}
        unit={key === "shelfCount" ? "" : "mm"}
        onChange={(n) => set({ ...p, [key]: n })}
      />
    )
  }
  return (
    <aside className={s.settings}>
      <ParameterHeading reset={reset} />
      <section>
        <h3>Dimensions</h3>
        {field("bay", "Clear bay width")}
        {field("depth", "Deck depth")}
        {field("height", "Height")}
        {field("shelfCount", "Shelves")}
        <div className={shared.row}>
          Overall width<span>{model.size[0]} mm</span>
        </div>
        <div className={shared.row}>
          Deck pitch<span>{+model.pitch.toFixed(2)} mm</span>
        </div>
        <div className={shared.row}>
          Clear opening height<span>{+model.opening.height.toFixed(2)} mm</span>
        </div>
      </section>
      <section>
        <h3>Frame</h3>
        <label className={`${shared.formRow} ${s.toggle}`}>
          Front rails
          <input
            type="checkbox"
            role="switch"
            aria-checked={p.frontRails}
            checked={p.frontRails}
            onChange={(e) => set({ ...p, frontRails: e.target.checked })}
          />
        </label>
        <label className={shared.row}>
          Timber section
          <select
            value={p.section}
            onChange={(e) => set({ ...p, section: e.target.value as Section })}
          >
            {Object.keys(sections).map((size) => (
              <option value={size} key={size}>
                {size} mm
              </option>
            ))}
          </select>
        </label>
        <label className={s.flooring}>
          Deck panel
          <select value={p.panel} onChange={(e) => set({ ...p, panel: e.target.value as Panel })}>
            {panelKeys.map((key) => (
              <option key={key} value={key}>
                {panelName(key)}
              </option>
            ))}
          </select>
        </label>
        {field("toe", "Floor to first bearer")}
        {field("seat", "Housing depth")}
        {field("gap", "Deck gap each end")}
      </section>
      <section>
        <p className={shared.legend}>{shelvingNote}</p>
      </section>
    </aside>
  )
}

/** Show absolute marks to avoid accumulating rounding error between decks. */
export function ShelfMarks({ model }: { model: ShelvingModel }) {
  return (
    <>
      <p>{model.markOut} All dimensions in millimetres.</p>
      <div className={shared.scroll}>
        <table>
          <thead>
            <tr>
              <th>Level</th>
              <th>Housing bottom</th>
              <th>Housing top</th>
              <th>Deck surface</th>
            </tr>
          </thead>
          <tbody>
            {model.levels.map(({ bottom, top, deck }, i) => (
              <tr key={bottom}>
                <th>{i + 1}</th>
                <td>{+bottom.toFixed(2)}</td>
                <td>{+top.toFixed(2)}</td>
                <td>{+deck.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
