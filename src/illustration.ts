import { encode } from "fast-png"
import { Box3, Vector3 } from "three"
import type { Part } from "./design.ts"
import { geometry } from "./scene.ts"

export type DrawingView = "assembled" | "frameFront" | "frameRear" | "exploded"

/** Orthographic depth-buffer rendering for offline reports. It uses the same
 * triangulation as the viewer without requiring a mounted canvas or WebGL. */
export function illustration(parts: Part[], view: DrawingView) {
  const frame = view === "frameFront" || view === "frameRear"
  const eye = (
    view === "frameFront"
      ? new Vector3(0.38, -1, 0.85)
      : view === "frameRear"
        ? new Vector3(-0.52, 1, 0.32)
        : new Vector3(0.56, -1, 0.49)
  ).normalize()
  const right = new Vector3(0, 0, 1).cross(eye).normalize()
  const down = right.clone().cross(eye)
  const bounds = new Box3()
  const triangles = []
  for (const [id, part] of parts.entries()) {
    if (frame && part.material === "board") continue
    const mesh = geometry(part)
    const { position, normal } = mesh.attributes
    const offset = new Vector3().setComponent(part.axis, part.start)
    if (view === "exploded") offset.add(new Vector3(...part.offset))
    function project(i: number) {
      const v = new Vector3().fromBufferAttribute(position, i).add(offset)
      const point = new Vector3(v.dot(right), v.dot(down), v.dot(eye))
      bounds.expandByPoint(point)
      return point
    }
    for (let i = 0; i < position.count; i += 3) {
      const n = new Vector3().fromBufferAttribute(normal, i)
      if (n.dot(eye) <= 0) continue
      const brightness = 0.71 + 0.26 * n.z - 0.12 * n.y - 0.1 * n.x
      const rgb = (part.material === "board" ? [226, 187, 137] : [243, 209, 161]).map((v) =>
        Math.round(v * brightness),
      )
      triangles.push({ vertices: [project(i), project(i + 1), project(i + 2)], rgb, id })
    }
    mesh.dispose()
  }
  const extent = bounds.getSize(new Vector3())
  const scale = 1650 / Math.max(extent.x, extent.y)
  const width = Math.ceil(extent.x * scale) + 4,
    height = Math.ceil(extent.y * scale) + 4
  const data = new Uint8Array(width * height * 3).fill(255)
  const depth = new Float32Array(width * height).fill(-Infinity)
  // Flush joists and rails share a plane, so depth alone cannot show their joints.
  const owners = frame ? new Uint16Array(width * height) : null
  for (const { vertices, rgb, id } of triangles) {
    const [a, b, c] = vertices.map((v) => v.sub(bounds.min).multiplyScalar(scale).addScalar(2))
    const determinant = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y)
    if (Math.abs(determinant) < 1e-6) continue
    const xMax = Math.max(a.x, b.x, c.x),
      yMax = Math.max(a.y, b.y, c.y)
    for (let y = Math.ceil(Math.min(a.y, b.y, c.y)); y <= yMax; y++) {
      for (let x = Math.ceil(Math.min(a.x, b.x, c.x)); x <= xMax; x++) {
        const u = ((b.y - c.y) * (x - c.x) + (c.x - b.x) * (y - c.y)) / determinant
        const v = ((c.y - a.y) * (x - c.x) + (a.x - c.x) * (y - c.y)) / determinant
        const w = 1 - u - v
        if (Math.min(u, v, w) < -1e-7) continue
        const index = y * width + x,
          z = u * a.z + v * b.z + w * c.z
        if (z > depth[index]) {
          depth[index] = z
          if (owners) owners[index] = id + 1
          data.set(rgb, index * 3)
        }
      }
    }
  }
  // Outline silhouettes and depth breaks without drawing triangulation edges.
  for (let i = width; i < depth.length - width; i++) {
    if (!Number.isFinite(depth[i])) continue
    if (
      (owners && (owners[i] !== owners[i - 1] || owners[i] !== owners[i - width])) ||
      Math.max(
        depth[i] - depth[i - 1],
        depth[i] - depth[i + 1],
        depth[i] - depth[i - width],
        depth[i] - depth[i + width],
      ) > 8
    )
      data.set([107, 78, 50], i * 3)
  }
  return { width, height, bytes: encode({ width, height, channels: 3, data }) }
}
