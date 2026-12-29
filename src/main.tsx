import {
  Box,
  Boxes,
  Braces,
  ChevronDown,
  Download,
  EyeOff,
  Focus,
  Hand,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Mouse,
  Orbit,
  PanelBottom,
  Plus,
  RotateCcw,
  Ruler,
  Scale,
  ScanLine,
  SlidersHorizontal,
  TableProperties,
  TriangleAlert,
  Wallet,
  Weight,
} from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import s from "./App.module.css"
import { estimate, materials } from "./design.ts"
import { mount, type View } from "./scene.ts"
import { analyse, type Parameters, workbench } from "./workbench.ts"

type Model = ReturnType<typeof workbench.build>
const pages = ["3D view", "Cutting list", "Cost estimate", "Load calculator"] as const
type Page = (typeof pages)[number]
const icons = [Box, TableProperties, Wallet, Scale]
const money = (n: number) => n.toLocaleString("en-AU", { style: "currency", currency: "AUD" })
const initialRates = { pine: 5, board: 25, waste: 10 }

function Field({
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
    <label className={s.field}>
      {label}
      <span>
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
function Settings({ p, set }: { p: Parameters; set: (next: Parameters) => void }) {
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
    <aside>
      <div className={s.heading}>
        <SlidersHorizontal size={18} />
        Parameters
        <button type="button" title="Reset parameters" onClick={() => set(workbench.defaults)}>
          <RotateCcw size={16} />
          Reset
        </button>
      </div>
      <section>
        <h3>Dimensions</h3>
        {field("length", "Length", 1200, 4800)}
        {field("depth", "Depth", Math.max(500, p.front + p.rear + 400), 1500)}
        {field("height", "Height", Math.max(650, p.shelfTop + 310), 1300)}
      </section>
      <section>
        <h3>Frame</h3>
        <div className={s.row}>
          Centre leg pairs
          <div className={s.counter}>
            <button
              type="button"
              title="Remove leg pair"
              disabled={!p.pairs}
              onClick={() => set({ ...p, pairs: p.pairs - 1 })}
            >
              <Minus />
            </button>
            {p.pairs}
            <button
              type="button"
              title="Add leg pair"
              disabled={p.pairs >= 4}
              onClick={() => set({ ...p, pairs: p.pairs + 1 })}
            >
              <Plus />
            </button>
          </div>
        </div>
        <div className={s.row}>
          Timber section<span>90 × 35 mm</span>
        </div>
        <div className={s.row}>
          Sheet thickness<span>19 mm</span>
        </div>
      </section>
      <section>
        <h3>Components</h3>
        {(["shelf", "braces"] as const).map((key) => (
          <label className={s.toggle} key={key}>
            {key === "shelf" ? <PanelBottom /> : <Braces />}
            {key === "shelf" ? "Lower shelf" : "Diagonal braces"}
            <input
              type="checkbox"
              role="switch"
              aria-checked={p[key]}
              checked={p[key]}
              onChange={() => set({ ...p, [key]: !p[key] })}
            />
          </label>
        ))}
        {p.shelf && field("shelfTop", "Shelf height", 130, p.height - 310)}
      </section>
      <details>
        <summary>
          Overhangs
          <ChevronDown />
        </summary>
        {field("front", "Front", 0, Math.min(300, p.depth - p.rear - 400))}
        {field("rear", "Rear", 0, Math.min(300, p.depth - p.front - 400))}
        {field("end", "Each end", 0, 200)}
      </details>
      <details>
        <summary>
          Joist spacing
          <ChevronDown />
        </summary>
        {field("topSpacing", "Top maximum", 150, 900)}
        {p.shelf && field("shelfSpacing", "Shelf maximum", 150, 900)}
      </details>
    </aside>
  )
}

function Viewer({ model }: { model: Model }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    overlay = useRef<SVGSVGElement>(null)
  const controls = useRef<ReturnType<typeof mount> | null>(null)
  const [exploded, explode] = useState(false),
    [dims, dimensions] = useState(true),
    [full, expand] = useState(false),
    [failed, fail] = useState(false)
  useEffect(() => {
    if (!canvas.current || !overlay.current) return
    try {
      controls.current = mount(canvas.current, overlay.current)
    } catch (error) {
      console.error(error)
      fail(true)
    }
    return () => controls.current?.dispose()
  }, [])
  useEffect(() => {
    controls.current?.update(model, exploded)
  }, [model, exploded])
  useEffect(() => {
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") expand(false)
    }
    window.addEventListener("keydown", handleEscape)
    return () => window.removeEventListener("keydown", handleEscape)
  }, [])
  return (
    <div className={s.stage} data-full={full}>
      <canvas
        ref={canvas}
        aria-label="Workbench model. Drag to rotate, right drag to pan and scroll to zoom."
      />
      <svg ref={overlay} aria-hidden="true" data-dims={dims} />
      {failed && (
        <div className={s.error}>
          3D rendering needs WebGL 2. Enable hardware acceleration and reload.
        </div>
      )}
      <div className={s.modes}>
        <button type="button" aria-pressed={!exploded} onClick={() => explode(false)}>
          <Box />
          Assembled
        </button>
        <button type="button" aria-pressed={exploded} onClick={() => explode(true)}>
          <Boxes />
          Exploded
        </button>
      </div>
      <div className={s.rightTools}>
        <button
          type="button"
          disabled={exploded}
          aria-pressed={!exploded && dims}
          title="Show dimensions"
          onClick={() => dimensions(!dims)}
        >
          {dims ? <Ruler /> : <EyeOff />}
          <span>Dimensions</span>
        </button>
        <button
          type="button"
          title={full ? "Exit full screen" : "Full screen"}
          onClick={() => expand(!full)}
        >
          {full ? <Minimize2 /> : <Maximize2 />}
        </button>
      </div>
      <div className={s.tools}>
        <button type="button" title="Zoom out" onClick={() => controls.current?.zoom(0.8)}>
          <Minus />
        </button>
        <button type="button" title="Zoom in" onClick={() => controls.current?.zoom(1.25)}>
          <Plus />
        </button>
        <button
          type="button"
          title="Reset view"
          onClick={() => controls.current?.view("Isometric")}
        >
          <Focus />
        </button>
        <details>
          <summary title="Camera views">
            <Orbit />
            <ChevronDown />
          </summary>
          <div>
            {(["Isometric", "Front", "Right", "Top"] as View[]).map((v) => (
              <button
                type="button"
                key={v}
                onClick={(e) => {
                  controls.current?.view(v)
                  e.currentTarget.closest("details")?.removeAttribute("open")
                }}
              >
                {v}
              </button>
            ))}
          </div>
        </details>
      </div>
      <div className={s.hint}>
        <Mouse />
        Rotate <Hand />
        Pan <ScanLine />
        Zoom
      </div>
    </div>
  )
}
function csv(rows: (string | number)[][], name: string) {
  const data = rows
    .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
    .join("\r\n")
  const link = document.createElement("a")
  link.href = URL.createObjectURL(new Blob([`\ufeff${data}`], { type: "text/csv;charset=utf-8" }))
  link.download = `${name}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
function App() {
  const [p, set] = useState(workbench.defaults),
    [page, show] = useState<Page>("3D view")
  const [rates, price] = useState(initialRates),
    [payload, load] = useState(200)
  const model = useMemo(() => workbench.build(p), [p])
  const cost = estimate(model.cuts, rates),
    rail = analyse(model, payload)
  const cutRows = model.cuts.map((c) => [
    c.name,
    materials[c.material],
    c.quantity,
    +c.length.toFixed(2),
    c.width,
    c.thickness,
    c.detail,
  ])
  const costs = [
    ["MGP10 pine", cost.pine, "m", rates.pine],
    ["Yellow Tongue", cost.board, "m²", rates.board],
  ] as const
  return (
    <>
      <header>
        <img src="/mark.svg" alt="" />
        workbench
        <b />
        <h1>{workbench.name}</h1>
        <details
          className={s.export}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false
          }}
        >
          <summary>
            <Download />
            Export
            <ChevronDown />
          </summary>
          <div onClickCapture={(e) => e.currentTarget.closest("details")?.removeAttribute("open")}>
            <button
              type="button"
              onClick={() =>
                csv(
                  [
                    [
                      "Part",
                      "Material",
                      "Qty",
                      "Length (mm)",
                      "Width (mm)",
                      "Thickness (mm)",
                      "Machining",
                    ],
                    ...cutRows,
                  ],
                  "workbench-cuts",
                )
              }
            >
              Cutting list · CSV
            </button>
            <button
              type="button"
              onClick={() =>
                csv(
                  [
                    ["Material", "Quantity", "Unit", "AUD per unit", "Amount (AUD)"],
                    ...costs.map(([name, q, u, r]) => [name, q, u, r, (q * r).toFixed(2)]),
                    ["Waste", rates.waste, "%", "", (cost.total - cost.subtotal).toFixed(2)],
                    ["Total", "", "", "", cost.total.toFixed(2)],
                  ],
                  "workbench-cost",
                )
              }
            >
              Cost estimate · CSV
            </button>
          </div>
        </details>
      </header>
      <main>
        <Settings p={p} set={set} />
        <article>
          <nav>
            {pages.map((item, i) => {
              const Icon = icons[i]
              return (
                <button
                  type="button"
                  key={item}
                  aria-current={page === item ? "page" : undefined}
                  onClick={() => show(item)}
                >
                  <Icon />
                  {item}
                </button>
              )
            })}
          </nav>
          {model.braceClash && (
            <div role="alert" className={s.clash}>
              Brace clearance is insufficient. Increase the frame depth or leg spacing, or reduce
              the brace rise before cutting.
            </div>
          )}
          {page === "3D view" ? (
            <Viewer model={model} />
          ) : (
            <div className={s.report}>
              <h2>{page}</h2>
              {page === "Cutting list" && (
                <>
                  <p>Blank sizes in millimetres. Allow for saw kerf and trim when buying stock.</p>
                  <div className={s.scroll}>
                    <table>
                      <thead>
                        <tr>
                          {[
                            "Part",
                            "Material",
                            "Qty",
                            "Length",
                            "Width",
                            "Thickness",
                            "Machining",
                          ].map((h) => (
                            <th key={h}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {cutRows.map((row) => (
                          <tr key={row[0]}>
                            {row.map((cell, i) => (
                              <td
                                key={
                                  ["part", "stock", "qty", "length", "width", "thickness", "notes"][
                                    i
                                  ]
                                }
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p>
                    Leg centres {model.pitch.toFixed(1)} mm apart. Top joist pattern{" "}
                    {model.topPitch.toFixed(1)} mm
                    {model.shelfPitch && `, shelf ${model.shelfPitch.toFixed(1)} mm`}. The last
                    joist sits inside the end leg.
                  </p>
                </>
              )}
              {page === "Cost estimate" && (
                <>
                  <p>Illustrative AUD rates. Enter supplier prices for your materials.</p>
                  <div className={s.inputs}>
                    {costs.map(([name, q, u, r], i) => (
                      <Field
                        key={name}
                        label={`${name} · ${q.toFixed(2)} ${u}`}
                        value={r}
                        step={0.01}
                        unit={`$/${u}`}
                        onChange={(n) => price({ ...rates, [i ? "board" : "pine"]: n })}
                      />
                    ))}
                    <Field
                      label="Waste allowance"
                      value={rates.waste}
                      max={100}
                      unit="%"
                      onChange={(waste) => price({ ...rates, waste })}
                    />
                    {costs.map(([name, q, , r]) => (
                      <div key={name} className={s.row}>
                        {name}
                        <strong>{money(q * r)}</strong>
                      </div>
                    ))}
                    <div className={s.row}>
                      Waste<strong>{money(cost.total - cost.subtotal)}</strong>
                    </div>
                    <h3 className={s.row}>
                      Estimated materials<strong>{money(cost.total)}</strong>
                    </h3>
                  </div>
                  <p>
                    Based on cut lengths and blank areas. Excludes whole-stock rounding, fasteners,
                    finishes, labour and delivery.
                  </p>
                </>
              )}
              {page === "Load calculator" && (
                <>
                  <p>Short-term bending of the two upper rails under an evenly distributed load.</p>
                  <div className={s.warning}>
                    <TriangleAlert />
                    This calculation cannot establish a safe working load. It excludes joints, sheet
                    strength, joist capacity, bearing, stability, impact and creep.
                  </div>
                  <div className={s.inputs}>
                    <Field label="Distributed payload" unit="kg" value={payload} onChange={load} />
                    {Object.entries({
                      "Upper frame mass": `${model.upperMass.toFixed(2)} kg`,
                      "Rail span": `${model.pitch.toFixed(1)} mm`,
                      "Midspan deflection": `${rail.sag.toFixed(3)} mm`,
                      "Bending stress": `${rail.bending.toFixed(2)} MPa`,
                      "Payload at assumed 6 MPa": `${rail.comparison.toFixed(1)} kg`,
                    }).map(([k, v]) => (
                      <div key={k} className={s.row}>
                        {k}
                        <strong>{v}</strong>
                      </div>
                    ))}
                  </div>
                  <p>
                    {rail.bending > 6 && "The applied load exceeds the assumed bending stress. "}The
                    model splits the payload and upper frame weight equally between simply supported
                    90 × 35 mm rails. It assumes an elastic modulus of 10,000 MPa and densities of
                    480 kg/m³ for pine and 680 kg/m³ for flooring.
                  </p>
                </>
              )}
            </div>
          )}
          <footer>
            {(
              [
                [Layers, "Parts", model.parts.length],
                [Ruler, "Timber length", `${cost.pine.toFixed(2)} m`],
                [Weight, "Est. mass", `${model.mass.toFixed(1)} kg`],
                [Wallet, "Est. cost", money(cost.total)],
              ] as const
            ).map(([Icon, label, value]) => (
              <div key={label}>
                <Icon />
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </footer>
        </article>
      </main>
    </>
  )
}
const root = document.getElementById("root")
if (!root) throw new Error("Missing application root")
createRoot(root).render(<App />)
