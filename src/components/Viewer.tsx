import {
  Box,
  Boxes,
  ChevronDown,
  Eye,
  EyeOff,
  Focus,
  Hand,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Mouse,
  Orbit,
  Plus,
  Ruler,
  ScanLine,
} from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { DisplayModel as Model } from "../app/config.ts"
import { renderStyles, type ViewSettings } from "../app/config.ts"
import { materials } from "../design/design.ts"
import { panelName } from "../design/panels.ts"
import shared from "../styles/shared.module.css"
import { mount, type View } from "../viewer/scene.ts"
import s from "./Viewer.module.css"

/** Own the WebGL scene only while the 3D tab is mounted. */
export default function Viewer({
  selection,
  select,
  model,
  view,
  update,
}: {
  selection: number[]
  select: (indices: number[]) => void
  model: Model
  view: ViewSettings
  update: (v: ViewSettings) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    overlay = useRef<SVGSVGElement>(null)
  const controls = useRef<ReturnType<typeof mount> | null>(null)
  const { exploded, showSheets, dims, style } = view
  const [labels, setLabels] = useState(false)
  const [hiddenNames, hide] = useState<string[]>([])
  const [axis, setAxis] = useState(-1)
  const [slice, setSlice] = useState(50)
  const [spread, setSpread] = useState(100)
  const [measure, setMeasure] = useState(false)
  const [distance, setDistance] = useState<number | null>(null)
  const sheets = new Set(
    model.members.filter(({ cut }) => cut.material === "board").map(({ cut }) => cut.name),
  )
  const names = [...new Set(model.members.map((m) => m.cut.name))]
  const member = model.members[selection[0]]
  const cut = member?.cut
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
    controls.current?.update(model, exploded ? spread / 100 : 0, showSheets, style)
    setDistance(null)
  }, [model, exploded, showSheets, style, spread])
  useEffect(() => {
    controls.current?.inspect({
      selection,
      hiddenNames,
      labels,
      axis,
      slice,
      measure,
      pick: select,
      distance: setDistance,
    })
  }, [selection, hiddenNames, labels, axis, slice, measure, select])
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
        aria-label="3D model. Drag to rotate, right drag to pan and scroll to zoom."
      />
      <svg ref={overlay} aria-hidden="true" data-dims={dims && showSheets && !exploded} />
      {failed && (
        <div role="alert" className={`${s.error} ${shared.warning}`}>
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
          onClick={() => {
            hide(hiddenNames.filter((n) => !sheets.has(n)))
            update({ ...view, showSheets: !showSheets })
          }}
        >
          {showSheets ? <EyeOff /> : <Eye />}
          <span>{showSheets ? "Hide sheets" : "Show sheets"}</span>
        </button>
        <button
          type="button"
          disabled={exploded || !showSheets}
          aria-pressed={!exploded && showSheets && dims}
          title={showSheets ? "Show dimensions" : "Show sheets to enable dimensions"}
          onClick={() => update({ ...view, dims: !dims })}
        >
          {dims && showSheets && !exploded ? <Ruler /> : <EyeOff />}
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
      <details className={s.inspect}>
        <summary>Inspect</summary>
        <div>
          {exploded && (
            <label>
              Separation {spread}%
              <input
                type="range"
                min="1"
                max="100"
                value={spread}
                onChange={(e) => setSpread(+e.target.value)}
              />
            </label>
          )}
          <label>
            <input type="checkbox" checked={labels} onChange={() => setLabels(!labels)} />
            Part labels
          </label>
          <label>
            <input
              type="checkbox"
              checked={measure}
              onChange={() => {
                setMeasure(!measure)
                setDistance(null)
              }}
            />
            Measure two points
          </label>
          <label>
            Section{" "}
            <select value={axis} onChange={(e) => setAxis(+e.target.value)}>
              <option value="-1">Off</option>
              <option value="0">Length</option>
              <option value="1">Depth</option>
              <option value="2">Height</option>
            </select>
          </label>
          {axis >= 0 && (
            <input
              aria-label="Section position"
              type="range"
              value={slice}
              onChange={(e) => setSlice(+e.target.value)}
            />
          )}
          <select
            aria-label="Select part"
            value={selection[0] ?? -1}
            onChange={(e) => {
              const i = +e.target.value
              select(i < 0 ? [] : [i])
              if (i < 0) return
              setMeasure(false)
              hide(hiddenNames.filter((name) => name !== model.members[i].cut.name))
              if (model.parts[i].material === "board" && !showSheets)
                update({ ...view, showSheets: true })
            }}
          >
            <option value="-1">Select part</option>
            {model.members.map(({ label }, i) => (
              <option value={i} key={label}>
                {label}
              </option>
            ))}
          </select>
          {names.map((name) => {
            const sheet = sheets.has(name)
            return (
              <label key={name}>
                <input
                  type="checkbox"
                  checked={(!sheet || showSheets) && !hiddenNames.includes(name)}
                  onChange={(e) => {
                    if (sheet && !showSheets) {
                      update({ ...view, showSheets: true })
                      hide([
                        ...hiddenNames.filter((n) => !sheets.has(n)),
                        ...[...sheets].filter((n) => n !== name),
                      ])
                      return
                    }
                    hide(
                      e.target.checked
                        ? hiddenNames.filter((n) => n !== name)
                        : [...hiddenNames, name],
                    )
                  }}
                />
                {name}
              </label>
            )
          })}
        </div>
      </details>
      {measure ? (
        <output className={s.info}>
          {distance === null ? "Pick two surface points" : `${distance.toFixed(1)} mm`} ·{" "}
          {exploded ? "Exploded" : "Assembled"}
        </output>
      ) : (
        cut && (
          <div className={s.info}>
            <button type="button" aria-label="Clear selection" onClick={() => select([])}>
              ×
            </button>
            <strong>
              {selection.length > 1 ? `${cut.name} × ${selection.length}` : member.label}
            </strong>{" "}
            · {model.cuts.includes(cut) ? `Cut ${model.cuts.indexOf(cut) + 1}` : "Owner supplied"}
            <br />
            {cut.panel ? panelName(cut.panel) : materials[cut.material]} · {+cut.length.toFixed(2)}{" "}
            × {cut.width} × {cut.thickness} mm
            <br />
            {cut.detail}
          </div>
        )
      )}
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
        <details className={shared.menu} name="viewer-tools">
          <summary
            title={`Render style · ${renderStyles[style]}`}
            aria-label={`Render style · ${renderStyles[style]}`}
          >
            <Layers />
            <ChevronDown />
          </summary>
          <div>
            {(Object.keys(renderStyles) as ViewSettings["style"][]).map((option) => (
              <button
                type="button"
                key={option}
                aria-pressed={style === option}
                onClick={(e) => {
                  update({ ...view, style: option })
                  e.currentTarget.closest("details")?.removeAttribute("open")
                }}
              >
                {renderStyles[option]}
              </button>
            ))}
          </div>
        </details>
        <details className={shared.menu} name="viewer-tools">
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
