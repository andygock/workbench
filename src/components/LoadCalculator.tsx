import { ChevronDown, Ruler } from "lucide-react"
import { useMemo } from "react"
import {
  assumptions,
  basis,
  distribution,
  frameEstimates,
  frameLoads,
  liftWarning,
  limits,
} from "../design/frameLoads.ts"
import type { Parameters } from "../design/workbench.ts"
import { analyse, type Model, referenceStress, stressNote } from "../design/workbench.ts"
import shared from "../styles/shared.module.css"
import { Field } from "./Field.tsx"
import { LegPositions } from "./LegPositions.tsx"
import s from "./LoadCalculator.module.css"
import { LoadFormulae } from "./LoadFormulae.tsx"
import { type CaseProps, Scenarios } from "./Scenarios.tsx"

/** Solve the frame limits only while the calculator is open, independently of payload edits. */
export default function LoadCalculator({
  loadCase,
  setLoadCase,
  parameters,
  inspect,
  model,
  payload,
  load,
  onMarkOut,
}: CaseProps & {
  parameters: Parameters
  inspect: (indices: number[]) => void
  model: Model
  payload: number
  load: (kg: number) => void
  onMarkOut: () => void
}) {
  const rail = analyse(model, payload)
  const loads = frameLoads(model, payload)
  const estimates = useMemo(() => frameEstimates(model), [model])
  return (
    <>
      <p>Freestanding frame · Uniform worktop load · Vertical loads only</p>
      <p>
        Calculations assume a fitted {model.topDeck} mm worktop and include its weight even when you
        supply your own sheets.
      </p>
      <div className={shared.warning}>{limits}</div>
      {loads.uplift && (
        <p role="alert" className={shared.warning}>
          {liftWarning}
        </p>
      )}
      <div className={shared.inputs}>
        <Field label="Distributed payload" unit="kg" value={payload} onChange={load} />
        <div className={shared.row}>
          Upper frame mass<strong>{model.upperMass.toFixed(2)} kg</strong>
        </div>
        <div className={shared.row}>
          Longest rail span<strong>{model.frontSpan.toFixed(1)} mm</strong>
        </div>
      </div>
      <h3>Upper frame payload estimates</h3>
      <div className={shared.inputs}>
        {Object.entries(estimates.values).map(([label, value]) => (
          <div className={shared.row} key={label}>
            {label}
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      {estimates.working && payload > estimates.working.kg && (
        <p className={shared.warning}>The entered load exceeds the provisional working estimate.</p>
      )}
      <Scenarios
        loadCase={loadCase}
        setLoadCase={setLoadCase}
        model={model}
        parameters={parameters}
        inspect={inspect}
        payload={payload}
        loads={loads}
      />
      <h3>Payload by failure mode</h3>
      <div className={shared.scroll}>
        <table className={s.proxies} aria-label="Payload estimates by failure mode">
          <thead>
            <tr>
              <th>Failure mode</th>
              <th>Characteristic limit</th>
              <th>Failure payload</th>
              <th>Working payload</th>
            </tr>
          </thead>
          <tbody>
            {estimates.rows.map((row) => (
              <tr key={row.name}>
                <td>{row.name}</td>
                <td>{row.limit}</td>
                <td>{row.governsFailure ? <strong>{row.failure}</strong> : row.failure}</td>
                <td>{row.governsWorking ? <strong>{row.working}</strong> : row.working}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>{estimates.note}</p>
      <p>{basis[0]}</p>
      <LoadFormulae model={model} loads={loads} estimates={estimates} payload={payload} />
      <details className={shared.breakdown}>
        <summary>
          Strength assumptions and sources
          <ChevronDown />
        </summary>
        {basis.slice(1).map((note) => (
          <p key={note}>{note}</p>
        ))}
      </details>
      <h3>Peak demands at {payload} kg · unfactored</h3>
      <div className={shared.inputs}>
        {Object.entries(loads.values).map(([label, value]) => (
          <div className={shared.row} key={label}>
            {label}
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <h3>Load model assumptions</h3>
      <p>{assumptions}</p>
      <p>{distribution}</p>
      <p>
        Elastic modulus 10,000 MPa. Pine density 480 kg/m³ and flooring density 680 kg/m³. The
        uniform worktop estimates exclude shelf loads.
      </p>
      <h3>Vertical reactions at the upper rail seats</h3>
      <table className={shared.marks}>
        <thead>
          <tr>
            <th>Leg centre (mm)</th>
            <th>Front (N)</th>
            <th>Rear (N)</th>
          </tr>
        </thead>
        <tbody>
          {loads.reactions.map((r) => (
            <tr key={r.centre}>
              <td>{r.centre}</td>
              <td>{r.front}</td>
              <td>{r.rear}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <details className={shared.breakdown}>
        <summary>
          Original rail comparison · {referenceStress} MPa
          <ChevronDown />
        </summary>
        <p>{stressNote}</p>
        <p>
          This separate calculation treats each bay as simply supported, with the load spread
          equally along both upper rails. Under the entered payload the bending stress is{" "}
          {rail.bending.toFixed(2)} MPa and midspan deflection is {rail.sag.toFixed(3)} mm.{" "}
          {rail.comparison > 0
            ? `This model reaches ${referenceStress} MPa at ${rail.comparison.toFixed(1)} kg of distributed payload.`
            : "The upper frame alone reaches or exceeds the reference stress."}
        </p>
      </details>
      <LegPositions model={model} />
      <button className={shared.planLink} type="button" onClick={onMarkOut}>
        <Ruler />
        View all frame dimensions
      </button>
    </>
  )
}
