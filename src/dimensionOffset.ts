import type { Vector2 } from "three"

/** Express a projected model axis in the dimension line's local SVG coordinates.
 * Switch axes near an edge-on view so the extension still separates the label
 * from the measured edge. Keep the gap in screen pixels as the camera zooms. */
export function dimensionOffset(
  line: Vector2,
  preferred: Vector2,
  alternate: Vector2,
  gap: number,
) {
  const tangent = line.clone().normalize()
  const direction = Math.abs(tangent.cross(preferred)) >= 0.3 ? preferred : alternate
  const offset = direction.clone().setLength(gap)
  return { along: tangent.dot(offset), across: tangent.cross(offset) }
}
