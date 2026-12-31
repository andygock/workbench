import { useEffect, useMemo, useRef, useState } from "react"
import {
  diameter,
  type FixingOptions,
  fixingPlan,
  jointShear,
  racking,
} from "../design/fasteners.ts"
import type { Model } from "../design/workbench.ts"
import { fixingMarks, nailSection } from "../drawings/fixings.ts"
import { mark } from "../drawings/markout.ts"
import shared from "../styles/shared.module.css"
import { type JointView, jointScene } from "../viewer/jointScene.ts"
import { Diagram } from "./Diagram.tsx"
import s from "./Fasteners.module.css"
import { Field } from "./Field.tsx"

function Detail(view: JointView) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<ReturnType<typeof jointScene> | null>(null)
  const [failed, fail] = useState(false)
  useEffect(() => {
    if (!canvas.current) return
    try {
      scene.current = jointScene(canvas.current)
    } catch {
      fail(true)
    }
    return () => scene.current?.dispose()
  }, [])
  useEffect(() => scene.current?.update(view), [view])
  return failed ? (
    <p>3D details require WebGL 2. Use the mark-out below.</p>
  ) : (
    <canvas
      ref={canvas}
      aria-label="Joint detail. Drag to orbit, scroll to zoom or select a nail below."
    />
  )
}

/** Isolate exploratory fixing details and stiffness estimates from design totals and exports. */
export default function Fasteners({
  model,
  options,
  set,
  payload,
}: {
  model: Model
  options: FixingOptions
  set: (value: FixingOptions) => void
  payload: number
}) {
  const plan = useMemo(() => fixingPlan(model, payload, options), [model, payload, options])
  const { joints } = plan
  const [location, locate] = useState({ group: "Top joist ends", index: 0, nail: 0 })
  const picker = useRef<HTMLSelectElement>(null)
  const [whole, overview] = useState(false)
  const [transparent, ghost] = useState(true)
  const [exploded, explode] = useState(false)
  const [visible, show] = useState(true)
  const groups = [...new Set(joints.map((j) => j.group))]
  const group = groups.includes(location.group) ? location.group : groups[0]
  const batch = joints.filter((j) => j.group === group)
  const joint = batch[location.index] ?? batch[0]
  const active = joint.nails[location.nail] ?? joint.nails[0]
  const shear = jointShear(joint)
  const flagged = joints.filter((j) => j.issues.length)
  const direction = active
    ? ["Right", "Left", "Rear", "Front", "Up", "Down"][
        active.head.findIndex((v, i) => v !== active.tip[i]) * 2 +
          (active.head.some((v, i) => v > active.tip[i]) ? 1 : 0)
      ]
    : ""
  function jump(index: number, nail = 0) {
    const item = joints[index]
    locate({
      group: item.group,
      index: joints.filter((j) => j.group === item.group).indexOf(item),
      nail,
    })
    overview(false)
  }
  return (
    <>
      <p>
        Trial layout · {plan.covered} of {plan.required} joints with positions · {plan.count}{" "}
        proposed nails · {flagged.length} joints to review
      </p>
      {plan.covered < plan.required && (
        <p className={shared.warning} role="alert">
          Incomplete layout. Some joints have no candidate position.
        </p>
      )}
      <p className={shared.warning}>
        For planning only. Do not drive flagged positions. Confirm joint details, sheet fixing
        requirements and nail suitability before fabrication. These checks do not establish a safe
        load.
      </p>
      <div className={s.options}>
        <label>
          <input
            type="checkbox"
            checked={options.pilot}
            onChange={(e) => set({ ...options, pilot: e.target.checked })}
          />{" "}
          Assume predrilled timber (0.8D)
        </label>
        <Field
          label="Panel target spacing"
          value={options.spacing}
          min={100}
          max={450}
          onChange={(spacing) => set({ ...options, spacing })}
        />
      </div>
      {model.layout.shelf && (
        <Field
          label="Distributed shelf payload"
          unit="kg"
          value={options.shelfPayload}
          onChange={(shelfPayload) => set({ ...options, shelfPayload })}
        />
      )}
      <h3>Joint details</h3>
      <div className={s.pickers}>
        <label>
          Joint type
          <select
            ref={picker}
            value={group}
            onChange={(e) => {
              locate({ group: e.target.value, index: 0, nail: 0 })
              overview(false)
            }}
          >
            {groups.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          Location
          <select
            value={batch.indexOf(joint)}
            onChange={(e) => {
              locate({ group, index: +e.target.value, nail: 0 })
              overview(false)
            }}
          >
            {batch.map((j, i) => (
              <option key={j.name} value={i}>
                {j.name}
                {j.issues.length ? " · review" : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className={s.tools}>
        <button type="button" aria-pressed={!whole} onClick={() => overview(false)}>
          Close-up
        </button>
        <button type="button" aria-pressed={whole} onClick={() => overview(true)}>
          Whole frame
        </button>
        <label>
          <input type="checkbox" checked={visible} onChange={() => show(!visible)} /> Nails
        </label>
        <label>
          <input type="checkbox" checked={transparent} onChange={() => ghost(!transparent)} />{" "}
          Transparent
        </label>
        <label>
          <input type="checkbox" checked={exploded} onChange={() => explode(!exploded)} /> Exploded
        </label>
      </div>
      <Detail
        model={model}
        joints={joints}
        joint={joint}
        active={active}
        whole={whole}
        visible={visible}
        transparent={transparent}
        exploded={exploded}
        pick={(item, n) => jump(joints.indexOf(item), item.nails.indexOf(n))}
      />
      <p>
        {joint.parts.map((i) => model.members[i].label).join(" → ")} · Drive towards{" "}
        {direction.toLowerCase() || "—"}. Drag to rotate. Select a shank or a row below.
      </p>
      {joint.issues.length > 0 && <p className={shared.warning}>{joint.issues.join(" · ")}</p>}
      <h3>Head positions · mm</h3>
      <p>
        From the left frame end (X), front frame face (Y) and floor (Z). Red shanks need review.
        Measurements refer to the assembled frame. Heads and tip shapes are schematic.
      </p>
      <div className={shared.scroll}>
        <table>
          <thead>
            <tr>
              {["Nail", "X", "Y", "Z", "Length × Ø", "Penetration", "Check"].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {joint.nails.map((n, i) => (
              <tr
                key={n.head.join()}
                className={active === n ? s.selected : undefined}
                onClick={() => jump(joints.indexOf(joint), i)}
              >
                <td>
                  <button type="button" aria-pressed={active === n}>
                    #{i + 1}
                  </button>
                </td>
                <td>{mark(n.head[0])}</td>
                <td>{mark(n.head[1])}</td>
                <td>{mark(n.head[2])}</td>
                <td>
                  {n.length} × {diameter}
                </td>
                <td>{n.embed}</td>
                <td>{[...new Set(n.issues)].join(" · ") || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {active && (
        <div className={s.details}>
          <Diagram view={fixingMarks(joint)} title="Running marks on driving face" />
          <Diagram view={nailSection(active)} title="Section through selected nail" />
        </div>
      )}
      <h3>Connection check</h3>
      {joint.kind === "joist" ? (
        <>
          <p>
            Two 90 × 2.8 mm plain-shank nails through the rail into end grain. Dry JD5 reference per
            nail 471 × 0.6 = 282.6 N. Equal direct shear, no withdrawal, eccentricity or group
            reduction modelled.
          </p>
          {joint.demand !== undefined && (
            <p>
              At{" "}
              {model.members[joint.parts[1]].cut.name === "Top joist"
                ? payload
                : options.shelfPayload}{" "}
              kg distributed on this level, this end carries {mark(joint.demand)} N.{" "}
              {shear
                ? `${mark(shear.perNail)} N per nail · ${mark(shear.resistance)} N characteristic group reference · ${mark(100 * shear.ratio)}% unfactored demand.`
                : "Resistance comparison withheld pending review."}
            </p>
          )}
        </>
      ) : (
        <p>
          {joint.kind === "seat"
            ? "Vertical bearing is through the timber seat. Nail restraint and withdrawal capacity are unverified."
            : joint.kind === "panel"
              ? "Trial row only. Verify panel type, adhesive, edge support, pull-through and fixing schedule with the sheet supplier."
              : "Single pin per brace end for the idealised axial model only. Verify end splits, joint eccentricity and compression buckling."}
        </p>
      )}
      {joint.pressure !== undefined && (
        <p>
          Seat bearing stress {joint.pressure.toFixed(3)} MPa · 10 MPa characteristic reference.
          Full contact assumed.
        </p>
      )}
      <details className={s.section} open={flagged.length > 0}>
        <summary>Review joints ({flagged.length})</summary>
        <div className={s.review}>
          {flagged.map((j) => (
            <button
              type="button"
              key={j.group + j.name}
              onClick={() => {
                jump(joints.indexOf(j))
                picker.current?.focus()
                picker.current?.scrollIntoView({ block: "center" })
              }}
            >
              <strong>
                {j.group} · {j.name}
              </strong>
              {j.issues.join(" · ")}
            </button>
          ))}
        </div>
      </details>
      {flagged.some((j) => j.kind === "seat") && (
        <p>
          At short rail ends, moving a nail sideways can leave too little timber at the leg edge.
          Review the joint geometry or use a separately specified connector.
        </p>
      )}
      <h3>Proposed quantities</h3>
      <p>Includes trial positions on supplied panels and joints awaiting review.</p>
      <table>
        <thead>
          <tr>
            <th>Length × diameter (mm)</th>
            <th>Count</th>
            <th>At flagged joints</th>
          </tr>
        </thead>
        <tbody>
          {plan.quantities.map((q) => (
            <tr key={q.length}>
              <td>
                {q.length} × {diameter}
              </td>
              <td>{q.count}</td>
              <td>{q.flagged}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Lateral rigidity · brace model</h3>
      <Field
        label="Horizontal test force"
        unit="N"
        value={options.horizontal}
        onChange={(horizontal) => set({ ...options, horizontal })}
      />
      <p>
        Separate load along each axis. Drift is between brace seats. No credit for panel restraint,
        leg bending or joint fixity. Unbraced directions have no estimate.
      </p>
      <div className={shared.scroll}>
        <table>
          <thead>
            <tr>
              <th>Direction</th>
              <th>Stiffness (N/mm)</th>
              <th>Drift (mm)</th>
              <th>Peak brace force (N)</th>
            </tr>
          </thead>
          <tbody>
            {racking(model, joints, options).map((r, i) => (
              <tr key={r.name}>
                <td>
                  {i ? "Depth" : "Length"}
                  {r.flagged ? " · ideal only" : ""}
                </td>
                {model.braceClash || r.drift === null ? (
                  <td colSpan={3}>{model.braceClash ? "Brace clash" : "No diagonal"}</td>
                ) : (
                  <>
                    <td>{mark(r.stiffness)}</td>
                    <td>{r.drift.toFixed(3)}</td>
                    <td>{mark(r.axial ?? 0)}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Rows marked ideal only assume the flagged joints are resolved. They cannot predict the
        stiffness of the proposed fixings. Ideal elastic pin-ended diagonals in parallel, each with
        two slip springs in series. E = 10,000 MPa, density 480 kg/m³. Assumes rigid load
        distribution and fixed lower seats. No overturning, floor movement, load reversal, creep or
        buckling check.
      </p>
      <details className={s.section}>
        <summary>Assumptions and sources</summary>
        <p>
          For 2.8 mm nails the screening distances are 14 mm to edges, 56 mm along grain and 28 mm
          across grain. With predrilling the latter two become 28 and 8.4 mm. End distance follows
          the along-grain limit. Shared timber uses conservative spacing. Penetration screens use
          10D side grain and 15D end grain. Check local grain, knots, actual tolerances, head access
          and splits separately.
        </p>
        <p>
          <a href="https://www.woodsolutions.com.au/sites/default/files/2025-10/WS%20TDG%2052%20-%20Timber%20Connectors.pdf#page=52">
            WoodSolutions · Timber Connectors, Table 10
          </a>
          . Screening assumptions only. The slip comparison uses{" "}
          <a href="https://www.svenskttra.se/siteassets/5-publikationer/pdfer/design-of-timber-structures-1-2016.pdf#page=146">
            Swedish Wood · Design of Timber Structures, p. 146
          </a>{" "}
          for service slip modulus. This is not an Australian compliance check.
        </p>
      </details>
    </>
  )
}
