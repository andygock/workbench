import assert from "node:assert/strict"
import test from "node:test"
import { Vector3 } from "three"
import { estimate } from "./design.ts"
import { geometry } from "./scene.ts"
import { analyse, workbench } from "./workbench.ts"

const model = workbench.build(workbench.defaults)
const rates = { pine: 5, board: 25, waste: 10 }
function close(value: number, expected: number, tolerance = 1e-6) {
  assert.ok(Math.abs(value - expected) < tolerance, `${value} differs from ${expected}`)
}
test("SolidCraft default mass, blank length and 200 kg rail results", () => {
  close(model.mass, 102.439762135)
  close(model.upperMass, 46.21872)
  close(estimate(model.cuts, rates).pine, 31.5672806593)
  const result = analyse(model, 200)
  close(result.comparison, 1373.87957912)
  close(result.sag, 0.235221519705)
})
test("each mesh matches one measured SolidCraft body", () => {
  // Minimum and maximum XYZ followed by volume in mm³, from Garage Workbench - Joinery.
  const bodies = [
    [0, 0, 0, 35, 90, 931, 2712150],
    [0, 0, 841, 3000, 35, 931, 9450000],
    [0, 0, 141, 3000, 35, 231, 9450000],
    [0, 560, 0, 35, 650, 931, 2712150],
    [0, 615, 841, 3000, 650, 931, 9450000],
    [0, 615, 141, 3000, 650, 231, 9450000],
    [35, 35, 841, 70, 615, 931, 1827000],
    [35, 35, 141, 70, 615, 231, 1827000],
    [2930, 35, 841, 2965, 615, 931, 1827000],
    [2930, 35, 141, 2965, 615, 231, 1827000],
    [0, -75, 931, 3000, 725, 950, 45600000],
    [0, 0, 231, 3000, 650, 250, 36545132],
    [0, 525, 275.99929, 1023.33333, 560, 815.00071, 3510084.04066],
    [35, 0, 270.62052, 70, 650, 820.37948, 2474266.35036],
    [2930, 0, 270.62052, 2965, 650, 820.37948, 2474266.35036],
    [988.33333, 0, 0, 1023.33333, 90, 931, 2712150],
    [988.33333, 560, 0, 1023.33333, 650, 931, 2712150],
    [529.16667, 35, 841, 564.16667, 615, 931, 1827000],
    [1023.33333, 35, 841, 1058.33333, 615, 931, 1827000],
    [1517.5, 35, 841, 1552.5, 615, 931, 1827000],
    [529.16667, 35, 141, 564.16667, 615, 231, 1827000],
    [1023.33333, 35, 141, 1058.33333, 615, 231, 1827000],
    [1517.5, 35, 141, 1552.5, 615, 231, 1827000],
    [1976.66667, 0, 0, 2011.66667, 90, 931, 2712150],
    [2965, 0, 0, 3000, 90, 931, 2712150],
    [1976.66667, 560, 0, 2011.66667, 650, 931, 2712150],
    [2965, 560, 0, 3000, 650, 931, 2712150],
    [1976.66667, 525, 275.99929, 3000, 560, 815.00071, 3510084.04066],
    [2011.66667, 35, 841, 2046.66667, 615, 931, 1827000],
    [2505.83333, 35, 841, 2540.83333, 615, 931, 1827000],
    [2011.66667, 35, 141, 2046.66667, 615, 231, 1827000],
    [2505.83333, 35, 141, 2540.83333, 615, 231, 1827000],
  ]
  for (const part of model.parts) {
    const geo = geometry(part)
    geo.translate(...new Vector3().setComponent(part.axis, part.start).toArray())
    geo.computeBoundingBox()
    const box = geo.boundingBox
    assert.ok(box)
    const coords = [...box.min.toArray(), ...box.max.toArray()]
    const index = bodies.findIndex((row) => coords.every((n, i) => Math.abs(n - row[i]) < 0.001))
    assert.ok(index >= 0, JSON.stringify(coords))
    const pos = geo.attributes.position
    const vertex = (i: number) => new Vector3().fromBufferAttribute(pos, i)
    let volume = 0
    for (let i = 0; i < pos.count; i += 3)
      volume += vertex(i).dot(vertex(i + 1).cross(vertex(i + 2))) / 6
    close(volume, bodies.splice(index, 1)[0][6], 10)
    geo.dispose()
  }
  assert.equal(bodies.length, 0)
})
test("optional parts and maximum joist pitch stay consistent across leg counts", () => {
  for (const pairs of [0, 1, 2, 3, 4])
    for (const shelf of [true, false])
      for (const braces of [true, false]) {
        const m = workbench.build({
          ...workbench.defaults,
          pairs,
          shelf,
          braces,
          topSpacing: 450,
          shelfSpacing: 300,
        })
        assert.equal(
          m.parts.length,
          m.cuts.reduce((n, c) => n + c.quantity, 0),
        )
        assert.equal(
          m.cuts.some((c) => c.name.startsWith("Shelf")),
          shelf,
        )
        assert.equal(
          m.cuts.find((c) => c.name === "Rear brace")?.quantity ?? 0,
          braces ? Math.min(2, pairs + 1) : 0,
        )
        assert.ok(m.topPitch <= 450 && (!shelf || Number(m.shelfPitch) <= 300))
        const cost = estimate(m.cuts, rates)
        close(cost.board, shelf ? 4.35 : 2.4)
        close(cost.total, (cost.pine * 5 + cost.board * 25) * 1.1)
      }
})
test("overhangs shorten frame stock and longer spans increase sag", () => {
  const m = workbench.build({ ...workbench.defaults, front: 100, end: 50, pairs: 0 })
  assert.equal(m.fl, 2900)
  assert.equal(m.cuts.find((c) => c.name === "Top joist")?.length, 555)
  assert.ok(analyse(m, 200).sag > analyse(model, 200).sag)
})
test("warn on steep braces that cannot clear the upper frame", () => {
  assert.equal(model.braceClash, false)
  const narrow = { ...workbench.defaults, length: 1200, pairs: 4 }
  assert.equal(workbench.build(narrow).braceClash, true)
  assert.equal(workbench.build({ ...narrow, braces: false }).braceClash, false)
})
