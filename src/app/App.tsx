import { lazy, useEffect, useMemo, useState } from "react"
import { CostEstimate } from "../components/CostEstimate.tsx"
import { CuttingList } from "../components/CuttingList.tsx"
import { Footer } from "../components/Footer.tsx"
import { Header } from "../components/Header.tsx"
import { Navigation } from "../components/Navigation.tsx"
import { Settings } from "../components/Settings.tsx"
import { StockControls } from "../components/StockControls.tsx"
import { TabBoundary } from "../components/TabBoundary.tsx"
import { estimate } from "../cutting/stock.ts"
import { materials } from "../design/design.ts"
import { fixingDefaults } from "../design/fasteners.ts"
import { panelName } from "../design/panels.ts"
import { workbench } from "../design/workbench.ts"
import shared from "../styles/shared.module.css"
import { money } from "../utils/money.ts"
import s from "./App.module.css"
import { type Configuration, canonicalBase, readConfiguration, shareUrl } from "./config.ts"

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

  const model = useMemo(() => workbench.build(p), [p])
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
      <Header config={config} cost={cost} cutRows={cutRows} joinWarning={joinWarning} />
      <main className={s.main}>
        <Settings
          opening={model.opening}
          p={p}
          set={(p) => {
            select([])
            update({ p })
          }}
          reset={() => {
            select([])
            setFixings(fixingDefaults)
            setLoadCase({ kg: 50, choice: "0" })
            setConfig(readConfiguration(canonicalBase))
          }}
        />
        <article className={s.workspace}>
          <Navigation page={page} show={show} />
          {model.braceClash && (
            <div role="alert" className={`${s.clash} ${shared.warning}`}>
              {model.braceWarning}
            </div>
          )}
          <TabBoundary key={page} page={page}>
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
                {page === "Mark-out" && <MarkOutViews model={model} />}
                {page === "Cutting list" && (
                  <>
                    {cost.joins && (
                      <p role="alert" className={shared.warning}>
                        {joinWarning}
                      </p>
                    )}

                    <CuttingList model={model} cutRows={cutRows} openFront={p.openFront} />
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
                {page === "Fasteners" && (
                  <Fasteners model={model} options={fixings} set={setFixings} payload={payload} />
                )}
                {page === "Load calculator" && (
                  <LoadCalculator
                    loadCase={loadCase}
                    setLoadCase={setLoadCase}
                    parameters={p}
                    model={model}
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
