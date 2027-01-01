import { lazy, useEffect, useMemo, useRef, useState } from "react"
import { CostEstimate } from "../components/CostEstimate.tsx"
import { CuttingList } from "../components/CuttingList.tsx"
import { Footer } from "../components/Footer.tsx"
import { Header } from "../components/Header.tsx"
import { Navigation } from "../components/Navigation.tsx"
import { Settings } from "../components/Settings.tsx"
import { ShelfMarks, ShelfSettings } from "../components/ShelfSettings.tsx"
import { StockControls } from "../components/StockControls.tsx"
import { TabBoundary } from "../components/TabBoundary.tsx"
import { estimate } from "../cutting/stock.ts"
import { materials } from "../design/design.ts"
import { fixingDefaults } from "../design/fasteners.ts"
import { panelName } from "../design/panels.ts"
import shared from "../styles/shared.module.css"
import { money } from "../utils/money.ts"
import s from "./App.module.css"
import {
  buildDesign,
  type Configuration,
  canonicalBase,
  readConfiguration,
  shareUrl,
} from "./config.ts"

const Fasteners = lazy(() => import("../components/Fasteners.tsx"))
const Viewer = lazy(() => import("../components/Viewer.tsx"))
const MarkOutViews = lazy(() => import("../components/MarkOutViews.tsx"))
const CuttingPlan = lazy(() => import("../components/CuttingPlan.tsx"))
const LoadCalculator = lazy(() => import("../components/LoadCalculator.tsx"))
/** Keep the URL, model and estimates derived from one configuration. */
export function App() {
  const [fixings, setFixings] = useState(fixingDefaults)
  const [config, setConfig] = useState(() => readConfiguration(location.href))
  const { p, page, prices, stock, payload, view } = config
  function update(changes: Partial<Configuration>) {
    setConfig((current) => ({ ...current, ...changes }))
  }
  function show(page: Configuration["page"]) {
    update({ page })
  }
  const localUrl = shareUrl(location.href, config)
  useEffect(() => {
    if (location.href !== localUrl) history.replaceState(history.state, "", localUrl)
  }, [localUrl])

  const design = useMemo(() => buildDesign(p), [p])
  const { model } = design
  const previous = useRef<Configuration | null>(null)
  function changeDesign(id: string) {
    const next = previous.current ?? readConfiguration(`${canonicalBase}?design=${id}`)
    previous.current = config
    select([])
    setConfig({ ...next, prices, stock })
  }
  function resetCurrent() {
    select([])
    if (design.kind === "workbench") {
      setFixings(fixingDefaults)
      setLoadCase({ kg: 50, choice: "0" })
    }
    setConfig(readConfiguration(`${canonicalBase}?design=${design.kind}`))
  }
  function setParameters(p: Configuration["p"]) {
    select([])
    update({ p })
  }
  const cost = useMemo(
    () => estimate(model.cuts, model.section, prices, stock),
    [model, prices, stock],
  )
  const [loadCase, setLoadCase] = useState({ kg: 50, choice: "0" })
  const [selection, select] = useState<number[]>([])
  const { joinWarning } = cost
  const cutRows = model.cuts.map((c) => [
    c.name,
    c.panel ? panelName(c.panel) : materials[c.material],
    c.quantity,
    +c.length.toFixed(2),
    c.width,
    c.thickness,
    c.detail,
  ])
  const total = cost.total === null ? "Unavailable" : money(cost.total)
  return (
    <>
      <Header
        key={design.kind}
        changeDesign={changeDesign}
        config={config}
        cost={cost}
        cutRows={cutRows}
        joinWarning={joinWarning}
      />
      <main className={s.main}>
        {design.kind === "shelving" ? (
          <ShelfSettings
            p={design.p}
            model={design.model}
            set={setParameters}
            reset={resetCurrent}
          />
        ) : (
          <Settings
            opening={design.model.opening}
            p={design.p}
            set={setParameters}
            reset={resetCurrent}
          />
        )}
        <article className={s.workspace}>
          <Navigation p={p} page={page} show={show} />
          {"braceClash" in model && model.braceClash && (
            <div role="alert" className={`${s.clash} ${shared.warning}`}>
              {model.braceWarning}
            </div>
          )}
          <TabBoundary key={design.kind + page} page={page}>
            {page === "3D view" ? (
              <Viewer
                selection={selection}
                select={select}
                model={model}
                view={view}
                update={(view) => update({ view })}
              />
            ) : (
              <div className={shared.report}>
                <h2>{page}</h2>
                {(page === "Cutting plan" || page === "Cost estimate") && (
                  <StockControls
                    stock={stock}
                    setStock={(stock) => update({ stock })}
                    cost={cost}
                  />
                )}
                {page === "Cutting plan" && (
                  <>
                    {cost.joins && (
                      <p role="alert" className={shared.warning}>
                        {joinWarning}
                      </p>
                    )}
                    <CuttingPlan result={cost} kerf={stock.kerf} />
                  </>
                )}
                {page === "Mark-out" &&
                  (design.kind === "shelving" ? (
                    <ShelfMarks model={design.model} />
                  ) : (
                    <MarkOutViews model={design.model} />
                  ))}
                {page === "Cutting list" && (
                  <>
                    {cost.joins && (
                      <p role="alert" className={shared.warning}>
                        {joinWarning}
                      </p>
                    )}

                    <CuttingList
                      model={model}
                      cutRows={cutRows}
                      openFront={"openFront" in p && p.openFront}
                    />
                  </>
                )}
                {page === "Cost estimate" && (
                  <CostEstimate
                    config={config}
                    cost={cost}
                    total={total}
                    joinWarning={joinWarning}
                    onPlan={() => show("Cutting plan")}
                    setPrices={(prices) => update({ prices })}
                  />
                )}
                {page === "Fasteners" && design.kind === "workbench" && (
                  <Fasteners
                    model={design.model}
                    options={fixings}
                    set={setFixings}
                    payload={payload}
                  />
                )}
                {page === "Load calculator" && design.kind === "workbench" && (
                  <LoadCalculator
                    loadCase={loadCase}
                    setLoadCase={setLoadCase}
                    parameters={design.p}
                    model={design.model}
                    payload={payload}
                    load={(payload) => update({ payload })}
                    onMarkOut={() => show("Mark-out")}
                  />
                )}
              </div>
            )}
          </TabBoundary>

          <Footer loss={cost.loss.overall} model={model} pine={cost.pine} total={total} />
        </article>
      </main>
    </>
  )
}
