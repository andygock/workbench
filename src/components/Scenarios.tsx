import { frameLoads, liftWarning } from "../design/frameLoads.ts"
import { comparisons, criticalMembers } from "../design/scenarios.ts"
import type { Model, Parameters } from "../design/workbench.ts"
import shared from "../styles/shared.module.css"
import { Field } from "./Field.tsx"
import s from "./LoadCalculator.module.css"

type LoadCase = { kg: number; choice: string }
export type CaseProps = { loadCase: LoadCase; setLoadCase: (value: LoadCase) => void }
type Context = { model: Model; inspect: (indices: number[]) => void }

/** Show signed reactions in station order on a common force scale. */
function Distribution({
  model,
  loads,
  inspect,
  level,
}: Context & { loads: ReturnType<typeof frameLoads>; level: "Top" | "Shelf" }) {
  const max = Math.max(...loads.rails.flatMap((r) => r.reactions.map(Math.abs)))
  const critical = criticalMembers(model, loads, level)
  return (
    <>
      <p>Rail seat reactions in newtons, left to right. Negative values indicate uplift.</p>
      {loads.rails.map((rail, i) => (
        <div className={s.forces} key={i ? "rear" : "front"}>
          <strong>{i ? "Rear" : "Front"}</strong>
          {rail.reactions.map((force, j) => (
            <span key={(i ? model.layout.stations : model.layout.frontStations)[j]}>
              {force.toFixed(0)}
              <i style={{ width: `${(Math.abs(force) * 100) / max}%` }} />
            </span>
          ))}
        </div>
      ))}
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
          <button
            type="button"
            className={shared.planLink}
            onClick={() => inspect(critical.indices)}
          >
            Highlight critical {level.toLowerCase()} members in 3D ↗
          </button>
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
  inspect,
  parameters,
  payload,
  loads,
}: CaseProps &
  Context & { parameters: Parameters; payload: number; loads: ReturnType<typeof frameLoads> }) {
  const { kg, choice } = loadCase
  const shelf = choice === "shelf" && !!model.layout.shelf
  const joist = Math.min(Number(choice) || 0, model.layout.top.length - 1)
  const result = frameLoads(model, kg, shelf ? { kind: "shelf" } : { kind: "point", joist })
  const rows = comparisons(parameters, payload)
  return (
    <>
      <h3>Uniform worktop load · force distribution</h3>
      <Distribution model={model} loads={loads} inspect={inspect} level="Top" />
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
          ? "Uniform load over the shelf rectangle with net panel mass spread evenly. Lower rails assumed continuous in housings with the same bearing and nail assumptions as the upper frame."
          : "Static point load at the selected joist’s midspan, shared equally by its two ends. No spreading to adjacent joists or eccentricity."}{" "}
        Includes the selected frame and panel weight. Deflections are relative to each member’s
        supports.
      </p>
      <Distribution
        model={model}
        loads={result}
        inspect={inspect}
        level={shelf ? "Shelf" : "Top"}
      />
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
