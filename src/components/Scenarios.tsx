import { lazy, Suspense, useMemo } from "react"
import { frameLoads, liftWarning } from "../design/frameLoads.ts"
import { comparisons, criticalMembers } from "../design/scenarios.ts"
import type { Model, Parameters } from "../design/workbench.ts"
import shared from "../styles/shared.module.css"
import { Field } from "./Field.tsx"
import s from "./LoadCalculator.module.css"
import { ReactionDiagram } from "./ReactionDiagram.tsx"

type LoadCase = { kg: number; choice: string }
export type CaseProps = { loadCase: LoadCase; setLoadCase: (value: LoadCase) => void }
const Preview = lazy(() => import("./PartPreview.tsx"))

/** Show signed reactions in station order on a common force scale. */
function Distribution({
  model,
  loads,
  level,
}: {
  model: Model
  loads: ReturnType<typeof frameLoads>
  level: "Top" | "Shelf"
}) {
  const critical = useMemo(() => criticalMembers(model, loads, level), [model, loads, level])
  const labels = critical.indices.map((i) => model.members[i].label).join(", ")
  return (
    <>
      <ReactionDiagram model={model} loads={loads} />
      {loads.uplift || loads.edgeLift ? (
        <p className={shared.warning}>
          {loads.uplift ? liftWarning : "Edge load distribution invalid."}
        </p>
      ) : (
        <>
          <p>
            Highest demand relative to characteristic limits · {critical.mode}. Unfactored
            comparison only.
          </p>
          <figure className={s.preview}>
            <Suspense fallback={null}>
              <Preview
                model={model}
                selection={critical.indices}
                label={`Critical members · ${labels}`}
              />
            </Suspense>
            <figcaption>
              <strong>Critical members</strong> · {labels}
            </figcaption>
          </figure>
        </>
      )}
    </>
  )
}

/** Additional cases are independent of the uniform payload used for estimates and exports. */
export function Scenarios({
  loadCase,
  setLoadCase,
  model,
  parameters,
  payload,
  loads,
}: CaseProps & {
  model: Model
  parameters: Parameters
  payload: number
  loads: ReturnType<typeof frameLoads>
}) {
  const { kg, choice } = loadCase
  const shelf = choice === "shelf" && !!model.layout.shelf
  const joist = Math.min(Number(choice) || 0, model.layout.top.length - 1)
  const result = useMemo(
    () => frameLoads(model, kg, shelf ? { kind: "shelf" } : { kind: "point", joist }),
    [model, kg, shelf, joist],
  )
  const rows = useMemo(() => comparisons(parameters, payload), [parameters, payload])
  return (
    <>
      <h3>Uniform worktop load · force distribution</h3>
      <Distribution model={model} loads={loads} level="Top" />
      <h3>Design sensitivity · {payload} kg distributed</h3>
      <p>
        Each row changes one setting. Change in rail midspan deflection is relative to the current
        design. Check brace clearance for marked options.
      </p>
      <div className={shared.scroll}>
        <table>
          <thead>
            <tr>
              <th>Change</th>
              <th>Rail (MPa)</th>
              <th>Rail (mm)</th>
              <th>Δ (mm)</th>
              <th>Joist end (N)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name}>
                <td>
                  {row.name}
                  {row.clash ? " · clash" : ""}
                </td>
                {row.valid ? (
                  <>
                    <td>{row.stress.toFixed(2)}</td>
                    <td>{row.sag.toFixed(3)}</td>
                    <td>{rows[0].valid ? (row.sag - rows[0].sag).toFixed(3) : "—"}</td>
                    <td>{row.joint.toFixed(0)}</td>
                  </>
                ) : (
                  <td colSpan={4}>Support uncertain</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Independent load cases</h3>
      <p>
        These replace the distributed worktop payload for this section only. They are excluded from
        shared links, exports and payload limits. No combined leg, sheet, fixing torque or stability
        check.
      </p>
      <label>
        Load location{" "}
        <select
          value={shelf ? "shelf" : String(joist)}
          onChange={(e) => setLoadCase({ kg, choice: e.target.value })}
        >
          {model.layout.shelf && <option value="shelf">Shelf · distributed</option>}
          {model.layout.top.map((x, i) => (
            <option key={x} value={i}>
              Top joist {i + 1} · {(x + model.layout.t / 2).toFixed(1)} mm from left frame end
            </option>
          ))}
        </select>
      </label>
      <Field
        label="Case payload"
        value={kg}
        onChange={(kg) => setLoadCase({ kg, choice })}
        unit="kg"
      />
      <p>
        {shelf
          ? "Uniform load over the shelf rectangle with net panel mass spread evenly. Lower rails assumed continuous in housings with the same bearing and connection assumptions as the upper frame."
          : "Static point load at the selected joist’s midspan, shared equally by its two ends. No spreading to adjacent joists or eccentricity."}{" "}
        Includes the selected frame and panel weight. Deflections are relative to each member’s
        supports.
      </p>
      <Distribution model={model} loads={result} level={shelf ? "Shelf" : "Top"} />
      {!result.uplift && !result.edgeLift && (
        <div className={shared.inputs}>
          {Object.entries(result.values).map(([name, value]) => (
            <div key={name} className={shared.row}>
              {name}
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
