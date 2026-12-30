import { Box3, EdgesGeometry, Plane, Vector3 } from "three"
import type { Part } from "../design/design.ts"
import { geometry } from "../viewer/geometry.ts"
import type { Drawing } from "./markout.ts"

type Edge = [Vector3, Vector3]
type Face = { bounds: Box3; planes: Plane[] }
const ink = "#111111"

/** Clip a projected edge against a triangle's three sides and its depth plane.
 * Equal-depth faces must leave joints between flush members visible. */
function hiddenInterval([a, b]: Edge, face: Face): [number, number] | undefined {
  const { min, max } = face.bounds
  if (
    Math.min(a.z, b.z) >= max.z ||
    Math.max(a.x, b.x) < min.x ||
    Math.min(a.x, b.x) > max.x ||
    Math.max(a.y, b.y) < min.y ||
    Math.min(a.y, b.y) > max.y
  )
    return
  let start = 0,
    end = 1
  for (const plane of face.planes) {
    const da = plane.distanceToPoint(a),
      db = plane.distanceToPoint(b)
    if (da > 0 && db > 0) return
    if (da > 0) start = Math.max(start, da / (da - db))
    if (db > 0) end = Math.min(end, da / (da - db))
    if (start >= end) return
  }
  return [start, end]
}

/** Project the real frame edges into paper millimetres for both SVG and PDF.
 * Removing hidden segments before drawing avoids raster artefacts in print. */
export function frameDrawing(parts: Part[], rear: boolean, height: number): Drawing {
  const eye = (rear ? new Vector3(-0.52, 1, 0.32) : new Vector3(0.38, -1, 0.85)).normalize()
  const right = new Vector3(0, 0, 1).cross(eye).normalize()
  const up = eye.clone().cross(right)
  const bounds = new Box3()
  const edges: Edge[] = [],
    faces: Face[] = []
  for (const part of parts) {
    if (part.material === "board") continue
    const mesh = geometry(part)
    const outline = new EdgesGeometry(mesh)
    function project(v: Vector3) {
      v.setComponent(part.axis, v.getComponent(part.axis) + part.start)
      return new Vector3(v.dot(right), v.dot(up), v.dot(eye))
    }
    const positions = mesh.attributes.position
    const vertices = Array.from({ length: positions.count }, (_, i) =>
      project(new Vector3().fromBufferAttribute(positions, i)),
    )
    for (let i = 0; i < vertices.length; i += 3) {
      const points = vertices.slice(i, i + 3)
      const plane = new Plane().setFromCoplanarPoints(points[0], points[1], points[2])
      if (plane.normal.z <= 1e-7) continue
      // Tolerance in model mm covers rounding in the single-precision mesh.
      plane.constant += 0.01
      const sides = points.map((p, j) => {
        const q = points[(j + 1) % 3]
        const normal = new Vector3(q.y - p.y, p.x - q.x, 0).normalize()
        return new Plane().setFromNormalAndCoplanarPoint(normal, p)
      })
      faces.push({ bounds: new Box3().setFromPoints(points), planes: [plane, ...sides] })
    }
    const lines = outline.attributes.position
    for (let i = 0; i < lines.count; i += 2) {
      const a = project(new Vector3().fromBufferAttribute(lines, i))
      const b = project(new Vector3().fromBufferAttribute(lines, i + 1))
      bounds.expandByPoint(a).expandByPoint(b)
      edges.push([a, b])
    }
    mesh.dispose()
    outline.dispose()
  }
  const centre = bounds.getCenter(new Vector3()),
    extent = bounds.getSize(new Vector3())
  const scale = Math.min(176 / extent.x, (height - 2) / extent.y)
  const elements: Drawing["elements"] = []
  const seen = new Set<string>()
  for (const edge of edges) {
    const hidden = faces
      .flatMap((face) => {
        const interval = hiddenInterval(edge, face)
        return interval ? [interval] : []
      })
      .sort((a, b) => a[0] - b[0])
    const point = (t: number): [number, number] => {
      const v = edge[0].clone().lerp(edge[1], t).sub(centre)
      return [89 + v.x * scale, height / 2 - v.y * scale]
    }
    let cursor = 0
    for (const [start, end] of [...hidden, [1, 1]]) {
      if (start - cursor > 1e-5) {
        const from = point(cursor),
          to = point(start)
        const key = [from.join(","), to.join(",")].sort().join("-")
        if (!seen.has(key)) elements.push({ kind: "line", from, to, colour: ink })
        seen.add(key)
      }
      cursor = Math.max(cursor, end)
    }
  }
  return { height, elements }
}
