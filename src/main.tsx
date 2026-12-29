import {
  Box,
  Boxes,
  Braces,
  ChevronDown,
  CodeXml,
  Download,
  Eye,
  EyeOff,
  Focus,
  Hand,
  Layers,
  Link2,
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
  Scissors,
  SlidersHorizontal,
  TableProperties,
  TriangleAlert,
  Wallet,
  Weight,
} from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import s from "./App.module.css"
import { CuttingPlan } from "./CuttingPlan.tsx"
import {
  type Configuration,
  canonicalBase,
  pages,
  readConfiguration,
  repositoryUrl,
  shareUrl,
  type ViewSettings,
} from "./config.ts"
import { materials } from "./design.ts"
import {
  assumptions,
  basis,
  distribution,
  frameEstimates,
  frameLoads,
  liftWarning,
  limits,
} from "./frameLoads.ts"
import { LoadFormulae } from "./LoadFormulae.tsx"
import { LegPositions, MarkOutViews } from "./MarkOutViews.tsx"
import { mount, type View } from "./scene.ts"
import { estimate, lengths } from "./stock.ts"
import {
  analyse,
  type Parameters,
  referenceStress,
  type Section,
  sections,
  stressNote,
  workbench,
} from "./workbench.ts"

type Model = ReturnType<typeof workbench.build>

const icons = [Box, Ruler, TableProperties, Scissors, Wallet, Scale]
const money = (n: number) => n.toLocaleString("en-AU", { style: "currency", currency: "AUD" })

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
        <label className={s.row}>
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

function Viewer({
  model,
  view,
  update,
}: {
  model: Model
  view: ViewSettings
  update: (v: ViewSettings) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    overlay = useRef<SVGSVGElement>(null)
  const controls = useRef<ReturnType<typeof mount> | null>(null)
  const { exploded, showSheets, dims } = view
  const [full, expand] = useState(false),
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
    controls.current?.update(model, exploded, showSheets)
  }, [model, exploded, showSheets])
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
        <button
          type="button"
          aria-pressed={!exploded}
          onClick={() => update({ ...view, exploded: false })}
        >
          <Box />
          Assembled
        </button>
        <button
          type="button"
          aria-pressed={exploded}
          onClick={() => update({ ...view, exploded: true })}
        >
          <Boxes />
          Exploded
        </button>
      </div>
      <div className={s.rightTools}>
        <button
          type="button"
          title={showSheets ? "Hide sheets" : "Show sheets"}
          onClick={() => update({ ...view, showSheets: !showSheets })}
        >
          {showSheets ? <EyeOff /> : <Eye />}
          <span>{showSheets ? "Hide sheets" : "Show sheets"}</span>
        </button>
        <button
          type="button"
          disabled={exploded}
          aria-pressed={!exploded && dims}
          title="Show dimensions"
          onClick={() => update({ ...view, dims: !dims })}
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
const requestedDesign = new URLSearchParams(location.search).get("design")
const supported = requestedDesign === null || requestedDesign === workbench.id
const initial = readConfiguration(supported ? location.href : canonicalBase)

function App() {
  const [p, set] = useState(initial.p),
    [page, show] = useState(initial.page)
  const [prices, setPrices] = useState(initial.prices),
    [stock, setStock] = useState(initial.stock),
    [payload, load] = useState(initial.payload)
  const [view, setView] = useState(initial.view)
  const config: Configuration = { p, page, prices, stock, payload, view }
  const link = shareUrl(canonicalBase, config)
  const localUrl = shareUrl(location.href, config)
  useEffect(() => {
    if (location.href !== localUrl) history.replaceState(history.state, "", localUrl)
  }, [localUrl])

  const [notice, setNotice] = useState("")
  useEffect(() => {
    if (!notice) return
    const timeout = setTimeout(() => setNotice(""), 3500)
    return () => clearTimeout(timeout)
  }, [notice])
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link)
      setNotice("Link copied")
    } catch {
      window.prompt("Copy this configuration link", link)
    }
  }
  const [creating, setCreating] = useState(false)
  async function exportReport() {
    if (creating) return
    setCreating(true)
    try {
      const { report } = await import("./report.ts")
      report(config, link).save(`${workbench.id}.pdf`)
    } catch (error) {
      console.error(error)
      setNotice("PDF export failed. Please try again.")
    } finally {
      setCreating(false)
    }
  }
  const model = useMemo(() => workbench.build(p), [p])
  const cost = useMemo(
      () => estimate(model.cuts, model.section, prices, stock),
      [model, prices, stock],
    ),
    rail = analyse(model, payload),
    loads = frameLoads(model, payload)
  const estimates = useMemo(() => frameEstimates(model), [model])
  const cutRows = model.cuts.map((c) => [
    c.name,
    materials[c.material],
    c.quantity,
    +c.length.toFixed(2),
    c.width,
    c.thickness,
    c.detail,
  ])
  const total = cost.total === null ? "Unavailable" : money(cost.total)
  const purchases = cost.rows.filter((row) => row.quantity > 0)
  const joinWarning =
    "A panel exceeds 3600 × 800 mm. The estimate allows for joined sheets. Check joint locations and support before cutting."
  return (
    <>
      <header>
        <img src="/mark.svg" alt="" />
        workbench
        <b />
        <h1>{workbench.name}</h1>
        <button type="button" className={s.share} title="Copy link" onClick={copyLink}>
          <Link2 />
          <span>Copy link</span>
        </button>
        {(creating || notice) && (
          <div role="status" className={s.notice}>
            {creating ? "Creating PDF…" : notice}
          </div>
        )}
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
            <button type="button" onClick={exportReport} disabled={creating}>
              Full report · PDF
            </button>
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
              disabled={!!cost.error}
              onClick={() =>
                csv(
                  [
                    [
                      "Bunnings item",
                      "Material",
                      "Quantity",
                      "AUD each",
                      "Amount (AUD)",
                      "Product",
                    ],
                    ...purchases.map((row) => [
                      row.id,
                      row.name,
                      row.quantity,
                      (row.cents / 100).toFixed(2),
                      ((row.quantity * row.cents) / 100).toFixed(2),
                      row.url,
                    ]),
                    ["", "Total", "", "", cost.total?.toFixed(2) ?? ""],
                    ...(cost.joins ? [[joinWarning]] : []),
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
            <Viewer model={model} view={view} update={setView} />
          ) : (
            <div key={page} className={s.report}>
              <h2>{page}</h2>
              {(page === "Cutting plan" || page === "Cost estimate") && (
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
                      <span>Sheets {cost.loss.sheets.percent.toFixed(2)}%</span>
                    </div>
                  )}
                  {cost.error && (
                    <p role="alert" className={s.warning}>
                      {cost.error}
                    </p>
                  )}
                </>
              )}
              {page === "Cutting plan" && (
                <>
                  {cost.joins && <p className={s.warning}>{joinWarning}</p>}
                  <CuttingPlan result={cost} kerf={stock.kerf} />
                </>
              )}
              {page === "Mark-out" && <MarkOutViews model={model} />}
              {page === "Cutting list" && (
                <>
                  {cost.joins && <p className={s.warning}>{joinWarning}</p>}
                  <p>Blank sizes in millimetres. See Cutting plan for stock layouts and offcuts.</p>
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
                    Leg centres {model.pitch.toFixed(1)} mm apart. Maximum joist spacing on top{" "}
                    {model.topPitch.toFixed(1)} mm
                    {model.shelfPitch && `, shelf ${model.shelfPitch.toFixed(1)} mm`}. The last
                    joist sits inside the end leg.
                  </p>
                </>
              )}
              {page === "Cost estimate" && (
                <>
                  <p>
                    Bunnings Australia · MGP10 H2 Blue Pine and 19 mm Yellow Tongue. Prices in AUD
                    checked 30 December 2026. Local prices and availability may vary.
                  </p>
                  {cost.joins && <p className={s.warning}>{joinWarning}</p>}
                  <div className={s.scroll}>
                    <table>
                      <thead>
                        <tr>
                          <th>Stock</th>
                          <th>Qty</th>
                          <th>Each</th>
                          <th>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {purchases.map((row) => (
                          <tr key={row.id}>
                            <td>
                              <a href={row.url} target="_blank" rel="noreferrer">
                                {row.name}
                              </a>
                            </td>
                            <td>{row.quantity}</td>
                            <td>{money(row.cents / 100)}</td>
                            <td>{money((row.quantity * row.cents) / 100)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr>
                          <th colSpan={3}>Estimated materials</th>
                          <th>{total}</th>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  <p>
                    Includes {stock.kerf} mm saw kerf. Excludes end trimming, fasteners, finishes,
                    labour and delivery.
                  </p>
                  <button className={s.planLink} type="button" onClick={() => show("Cutting plan")}>
                    <Scissors />
                    View cutting plan and material loss
                  </button>
                  <details className={s.breakdown}>
                    <summary>
                      Edit Bunnings prices
                      <ChevronDown />
                    </summary>
                    <div className={s.inputs}>
                      {cost.rows.map((row) => (
                        <Field
                          key={row.id}
                          label={row.name}
                          value={row.cents / 100}
                          unit="$/ea"
                          step={0.01}
                          onChange={(n) => setPrices({ ...prices, [row.id]: Math.round(n * 100) })}
                        />
                      ))}
                    </div>
                    <button type="button" onClick={() => setPrices({})}>
                      <RotateCcw />
                      Reset all prices
                    </button>
                  </details>
                </>
              )}
              {page === "Load calculator" && (
                <>
                  <p>Freestanding frame · Uniform worktop load · Vertical loads only</p>
                  <div className={s.warning}>
                    <TriangleAlert />
                    {limits}
                  </div>
                  {loads.uplift && (
                    <p role="alert" className={s.warning}>
                      {liftWarning}
                    </p>
                  )}
                  <div className={s.inputs}>
                    <Field label="Distributed payload" unit="kg" value={payload} onChange={load} />
                    <div className={s.row}>
                      Upper frame mass<strong>{model.upperMass.toFixed(2)} kg</strong>
                    </div>
                    <div className={s.row}>
                      Rail span (leg centres)<strong>{model.pitch.toFixed(1)} mm</strong>
                    </div>
                  </div>
                  <h3>Upper frame payload estimates</h3>
                  <div className={s.inputs}>
                    {Object.entries(estimates.values).map(([label, value]) => (
                      <div className={s.row} key={label}>
                        {label}
                        <strong>{value}</strong>
                      </div>
                    ))}
                  </div>
                  {estimates.working && payload > estimates.working.kg && (
                    <p className={s.warning}>
                      The entered load exceeds the provisional working estimate.
                    </p>
                  )}
                  <h3>Payload by failure mode</h3>
                  <div className={s.scroll}>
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
                            <td>
                              {row.governsFailure ? <strong>{row.failure}</strong> : row.failure}
                            </td>
                            <td>
                              {row.governsWorking ? <strong>{row.working}</strong> : row.working}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p>{estimates.note}</p>
                  <p>{basis[0]}</p>
                  <LoadFormulae
                    model={model}
                    loads={loads}
                    estimates={estimates}
                    payload={payload}
                  />
                  <details className={s.breakdown}>
                    <summary>
                      Strength assumptions and sources
                      <ChevronDown />
                    </summary>
                    {basis.slice(1).map((note) => (
                      <p key={note}>{note}</p>
                    ))}
                  </details>
                  <h3>Peak demands at {payload} kg · unfactored</h3>
                  <div className={s.inputs}>
                    {Object.entries(loads.values).map(([label, value]) => (
                      <div className={s.row} key={label}>
                        {label}
                        <strong>{value}</strong>
                      </div>
                    ))}
                  </div>
                  <h3>Load model assumptions</h3>
                  <p>{assumptions}</p>
                  <p>{distribution}</p>
                  <p>
                    Elastic modulus 10,000 MPa. Pine density 480 kg/m³ and flooring density 680
                    kg/m³. The calculation excludes loads on the shelf.
                  </p>
                  <h3>Vertical reactions at the upper rail seats</h3>
                  <table className={s.marks}>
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
                  <details className={s.breakdown}>
                    <summary>
                      Original rail comparison · {referenceStress} MPa
                      <ChevronDown />
                    </summary>
                    <p>{stressNote}</p>
                    <p>
                      This separate calculation treats each bay as simply supported, with the load
                      spread equally along both upper rails. Under the entered payload the bending
                      stress is {rail.bending.toFixed(2)} MPa and midspan deflection is{" "}
                      {rail.sag.toFixed(3)} mm.{" "}
                      {rail.comparison > 0
                        ? `This model reaches ${referenceStress} MPa at ${rail.comparison.toFixed(1)} kg of distributed payload.`
                        : "The upper frame alone reaches or exceeds the reference stress."}
                    </p>
                  </details>
                  <LegPositions model={model} />
                  <button className={s.planLink} type="button" onClick={() => show("Mark-out")}>
                    <Ruler />
                    View all frame dimensions
                  </button>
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
                [Wallet, "Est. cost", total],
              ] as const
            ).map(([Icon, label, value]) => (
              <div key={label}>
                <Icon />
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
            <a
              className={s.repo}
              href={repositoryUrl}
              target="_blank"
              rel="noreferrer"
              title="View workbench on GitHub"
            >
              <CodeXml />
              <span>GitHub</span>
            </a>
          </footer>
        </article>
      </main>
    </>
  )
}
const root = document.getElementById("root")
if (!root) throw new Error("Missing application root")
createRoot(root).render(
  supported ? (
    <App />
  ) : (
    <div className={s.report}>
      <h1>Design unavailable</h1>
      <p>This version of workbench cannot open that design.</p>
      <a href={`?design=${workbench.id}`}>Open {workbench.name}</a>
    </div>
  ),
)
