import assert from "node:assert/strict"
import test from "node:test"
import { Vector2 } from "three"
import { dimensionOffset } from "./dimensionOffset.ts"

test("length and depth extensions meet along projected Z across orbit angles", () => {
  for (const angle of [0.2, 0.7, 1.1, 2.5, 4, 5.9]) {
    const x = new Vector2(Math.cos(angle), Math.sin(angle) * 0.4)
    const y = new Vector2(-Math.sin(angle), Math.cos(angle) * 0.4)
    const down = new Vector2(0, 0.92)
    for (const line of [x, y]) {
      const { along, across } = dimensionOffset(line, down, x, 38)
      const screen = new Vector2(along, across).rotateAround(new Vector2(), line.angle())
      assert.ok(screen.distanceTo(new Vector2(0, 38)) < 1e-9)
    }
  }
})

test("edge-on extensions use the remaining visible axis", () => {
  const x = new Vector2(1, 0)
  const y = new Vector2(0, -1)
  for (const axis of [new Vector2(), x, new Vector2(0, 0.01)]) {
    assert.deepEqual(dimensionOffset(x, axis, y, 22), { along: 0, across: -22 })
  }
})
