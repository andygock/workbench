import {
  Box,
  Boxes,
  ChevronDown,
  Eye,
  EyeOff,
  Focus,
  Hand,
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
import s from "./App.module.css"
import type { ViewSettings } from "./config.ts"
import type { Model } from "./markout.ts"
import { mount, type View } from "./scene.ts"

/** Own the WebGL scene only while the 3D tab is mounted. */
export default function Viewer({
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
