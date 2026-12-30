import {
  Box,
  Braces,
  ChevronDown,
  CodeXml,
  Download,
  Layers,
  Link2,
  Minus,
  PanelBottom,
  Plus,
  RotateCcw,
  Ruler,
  Scale,
  Scissors,
  SlidersHorizontal,
  TableProperties,
  Wallet,
  Weight,
} from "lucide-react"
import { Component, lazy, type ReactNode, Suspense, useEffect, useMemo, useState } from "react"
import { createRoot } from "react-dom/client"
import s from "./App.module.css"
import {
  type Configuration,
  canonicalBase,
  pages,
  readConfiguration,
  repositoryUrl,
  shareUrl,
} from "./config.ts"
import { materials } from "./design.ts"
import { Field } from "./Field.tsx"
import { estimate, lengths } from "./stock.ts"
import {
  minimumHeight,
  type Parameters,
  type Section,
  sections,
  setShelf,
  workbench,
} from "./workbench.ts"

const Viewer = lazy(() => import("./Viewer.tsx"))
const MarkOutViews = lazy(() => import("./MarkOutViews.tsx"))
const CuttingPlan = lazy(() => import("./CuttingPlan.tsx"))
const LoadCalculator = lazy(() => import("./LoadCalculator.tsx"))

/** Keep navigation and settings usable if a tab fails to load after deployment. */
class TabBoundary extends Component<{ children: ReactNode; page: string }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    const { page, children } = this.props
    if (this.state.failed)
      return (
        <div className={s.report} role="alert">
          <p>Could not open {page}. Reload to try again.</p>
          <button type="button" onClick={() => location.reload()}>
            Reload
          </button>
        </div>
      )
    return (
      <Suspense
        fallback={
          <div className={s.report} role="status">
            Loading {page}…
          </div>
        }
      >
        {children}
      </Suspense>
    )
  }
}

const icons = [Box, Ruler, TableProperties, Scissors, Wallet, Scale]
const money = (n: number) => n.toLocaleString("en-AU", { style: "currency", currency: "AUD" })

function Settings({
  p,
  set,
  opening,
  reset,
}: {
  reset: () => void
  opening: ReturnType<typeof workbench.build>["opening"]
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
    <aside>
      <div className={s.heading}>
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
      <section>
        <h3>Dimensions</h3>
        {field("length", "Length", 1200, 4800)}
        {field("depth", "Depth", Math.max(500, p.front + p.rear + 400), 1500)}
        {field("height", "Height", minimumHeight(p), 1300)}
        <div className={s.row}>
          {p.shelf ? "Shelf opening height" : "Floor opening height"}
          <span>{opening.height} mm</span>
        </div>
        <div className={s.row}>
          {opening.bays > 1 ? "Clear width per front bay" : "Clear front width"}
          <span>{+opening.width.toFixed(1)} mm</span>
        </div>
      </section>
      <section>
        <h3>Frame</h3>
        <div className={s.row}>
          {p.openFront ? "Rear centre legs" : "Centre leg pairs"}
          <div className={s.counter}>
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
        <label className={s.toggle}>
          Omit front centre legs
          <input
            type="checkbox"
            role="switch"
            aria-checked={p.openFront}
            checked={p.openFront}
            onChange={() => set({ ...p, openFront: !p.openFront })}
          />
        </label>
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
              onChange={() =>
                set(key === "shelf" ? setShelf(p, !p.shelf) : { ...p, braces: !p.braces })
              }
            />
          </label>
        ))}
        <label className={s.toggle}>
          <Layers />
          Use own sheets
          <input
            type="checkbox"
            role="switch"
            aria-checked={p.ownSheets}
            checked={p.ownSheets}
            onChange={() => set({ ...p, ownSheets: !p.ownSheets })}
          />
        </label>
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
  function reset() {
    const defaults = readConfiguration(canonicalBase)
    set(defaults.p)
    show(defaults.page)
    setPrices(defaults.prices)
    setStock(defaults.stock)
    load(defaults.payload)
    setView(defaults.view)
  }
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
  )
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
        <Settings opening={model.opening} p={p} set={set} reset={reset} />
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
              {model.braceWarning}
            </div>
          )}
          <TabBoundary key={page} page={page}>
            {page === "3D view" ? (
              <Viewer model={model} view={view} update={setView} />
            ) : (
              <div className={s.report}>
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
                        {!p.ownSheets && <span>Sheets {cost.loss.sheets.percent.toFixed(2)}%</span>}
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
                    <p>
                      Blank sizes in millimetres. See Cutting plan for stock layouts and offcuts.
                    </p>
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
                                    [
                                      "part",
                                      "stock",
                                      "qty",
                                      "length",
                                      "width",
                                      "thickness",
                                      "notes",
                                    ][i]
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
                      {p.openFront ? "Rear leg" : "Leg"} centres {model.pitch.toFixed(1)} mm apart.
                      Maximum joist spacing on top {model.topPitch.toFixed(1)} mm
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
                      {p.ownSheets && " Sheet stock supplied by you is excluded."}
                    </p>
                    <button
                      className={s.planLink}
                      type="button"
                      onClick={() => show("Cutting plan")}
                    >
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
                            onChange={(n) =>
                              setPrices({ ...prices, [row.id]: Math.round(n * 100) })
                            }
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
                  <LoadCalculator
                    model={model}
                    payload={payload}
                    load={load}
                    onMarkOut={() => show("Mark-out")}
                  />
                )}
              </div>
            )}
          </TabBoundary>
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
