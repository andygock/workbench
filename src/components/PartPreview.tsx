import { useEffect, useRef, useState } from "react"
import type { DisplayModel as Model } from "../app/config.ts"
import { mount } from "../viewer/scene.ts"

/** Reuse the camera and geometry across selections so highlighting only changes materials. */
export default function PartPreview({
  model,
  selection,
  label,
}: {
  model: Model
  selection: number[]
  label: string
}) {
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
      selection,
      hiddenNames: [],
      labels: false,
      axis: -1,
      slice: 50,
      measure: false,
      pick: () => {},
      distance: () => {},
    })
  }, [selection])
  if (failed) return <p>3D preview requires WebGL 2.</p>
  return <canvas ref={canvas} aria-label={`${label}. Drag to rotate.`} />
}
