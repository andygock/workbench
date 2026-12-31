import { useEffect, useRef, useState } from "react"
import type { Cut } from "../design/design.ts"
import type { Model } from "../design/workbench.ts"
import { mount } from "../viewer/scene.ts"

/** Reuse the camera and geometry across rows so hovering only changes materials. */
export default function CutPreview({ model, active }: { model: Model; active?: Cut }) {
  const canvas = useRef<HTMLCanvasElement>(null)

  const scene = useRef<ReturnType<typeof mount> | null>(null)
  const [failed, fail] = useState(false)
  useEffect(() => {
    if (!canvas.current) return
    try {
      scene.current = mount(canvas.current)
    } catch {
      fail(true)
    }
    return () => scene.current?.dispose()
  }, [])
  useEffect(() => {
    scene.current?.update(model, 0, true, "hidden")
  }, [model])
  useEffect(() => {
    scene.current?.inspect({
      selection: model.members.flatMap(({ cut }, i) => (cut === active ? [i] : [])),
      hiddenNames: [],
      labels: false,
      axis: -1,
      slice: 50,
      measure: false,
      pick: () => {},
      distance: () => {},
    })
  }, [model, active])
  if (failed) return <p>3D preview requires WebGL 2.</p>
  return <canvas ref={canvas} aria-label="Cutting list preview. Drag to rotate." />
}
