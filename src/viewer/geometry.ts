import * as T from "three"
import type { Part } from "../design/design.ts"

/** Map profile coordinates back to CAD axes, keeping the extrusion winding intact. */
export function geometry(part: Part) {
  const shape = new T.Shape(part.profile.map(([x, y]) => new T.Vector2(x, y)))
  const geo = new T.ExtrudeGeometry(shape, { depth: part.depth, bevelEnabled: false })
  if (part.axis === 1) geo.rotateX(Math.PI / 2).translate(0, part.depth, 0)
  if (part.axis === 0)
    geo.applyMatrix4(
      new T.Matrix4().makeBasis(
        new T.Vector3(0, 1, 0),
        new T.Vector3(0, 0, 1),
        new T.Vector3(1, 0, 0),
      ),
    )
  geo.computeBoundingBox()
  if (!geo.boundingBox) throw new Error("Empty geometry")
  const sizes = geo.boundingBox.getSize(new T.Vector3()).toArray()
  const order = [0, 1, 2].sort((a, b) => sizes[b] - sizes[a])
  const { position, uv } = geo.attributes
  for (let i = 0; i < position.count; i++) {
    const [a, b, c] = order.map((j) => position.getComponent(i, j))
    uv.setXY(i, a / 820, (b + c) / 410)
  }
  return geo
}
