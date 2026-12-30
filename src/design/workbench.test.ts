import assert from "node:assert/strict"
import test from "node:test"
import { Vector3 } from "three"
import { estimate } from "../cutting/stock.ts"
import { geometry } from "../viewer/geometry.ts"
import { analyse, workbench } from "./workbench.ts"

const model = workbench.build({ ...workbench.defaults, braces: true })
function close(value: number, expected: number, tolerance = 1e-6) {
  assert.ok(Math.abs(value - expected) < tolerance, `${value} differs from ${expected}`)
}
test("open front removes only intermediate front legs and their shelf notches", () => {
  assert.equal(workbench.defaults.braces, false)
  for (const shelf of [true, false]) {
    const p = { ...workbench.defaults, shelf }
    const full = workbench.build(p)
    const desk = workbench.build({ ...p, openFront: true })
    assert.equal(desk.opening.height, shelf ? 591 : 841)
    assert.equal(desk.opening.width, 2930)
    close(full.opening.width, 2965 / 3 - 35)
    assert.equal(desk.cuts.find((c) => c.name === "Leg")?.quantity, 6)
    assert.equal(desk.parts.length, full.parts.length - 2)
    assert.deepEqual(desk.layout.frontStations, [0, 2965])
    const board = desk.parts.find((part) => part.material === "board" && part.start === 231)
    assert.equal(!!board, shelf)
    if (board) {
      const internal = board.profile.filter(([x]) => x > 36 && x < 2964)
      assert.equal(internal.length, 8)
      assert.ok(internal.every(([, y]) => y >= 559))
    }
  }
})

test("SolidCraft default mass, blank length and 200 kg rail results", () => {
  close(model.mass, 102.439762135)
  close(model.upperMass, 46.21872)
  close(estimate(model.cuts, model.section).pine, 31.5672806593)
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
        const cost = estimate(m.cuts, m.section)
        close(cost.board, shelf ? 4.35 : 2.4)
        assert.equal(cost.rows.at(-1)?.quantity, shelf ? 2 : 1)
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
  const narrow = { ...workbench.defaults, braces: true, length: 1200, pairs: 4 }
  assert.equal(workbench.build(narrow).braceClash, true)
  assert.equal(workbench.build({ ...narrow, braces: false }).braceClash, false)
})

test("raised shelves can make the rear and end braces intersect before the plumb cuts clash", () => {
  const raised = { ...workbench.defaults, braces: true, shelfTop: 640 }
  for (const pairs of [0, 1, 2, 3, 4]) {
    const model = workbench.build({ ...raised, pairs })
    assert.equal(model.braceClash, true)
    assert.match(model.braceWarning, /braces overlap/)
  }
  assert.equal(workbench.build({ ...raised, braces: false }).braceClash, false)
  assert.equal(workbench.build({ ...raised, shelfTop: 567 }).braceClash, false)
  assert.equal(workbench.build({ ...raised, shelfTop: 568 }).braceClash, true)
  const compact = workbench.build({
    ...workbench.defaults,
    braces: true,
    length: 1200,
    end: 200,
    pairs: 4,
    depth: 550,
    section: "90 × 45",
  })
  assert.match(compact.braceWarning, /overlap and clash with the frame/)
})

test("exploded parts have disjoint bounds across frame sizes and component options", () => {
  for (const dimensions of [
    {},
    { length: 1200, depth: 500, height: 650, end: 200, front: 50, rear: 50, shelfTop: 130 },
    { length: 4800, depth: 1500, height: 1300, shelfTop: 990, topSpacing: 150, shelfSpacing: 150 },
  ]) {
    for (const pairs of [0, 1, 2, 3, 4]) {
      for (const shelf of [true, false]) {
        for (const braces of [true, false]) {
          const config = { ...workbench.defaults, ...dimensions, pairs, shelf, braces }
          const boxes = workbench.build(config).parts.map((part) => {
            const geo = geometry(part)
            const translation = new Vector3()
              .setComponent(part.axis, part.start)
              .add(new Vector3(...part.offset))
            assert.ok(geo.boundingBox)
            const box = geo.boundingBox.translate(translation)
            geo.dispose()
            return box
          })
          for (const [i, box] of boxes.entries()) {
            for (let j = 0; j < i; j++) {
              assert.ok(
                !box.intersectsBox(boxes[j]),
                `Parts ${i} and ${j} overlap in ${JSON.stringify(config)}`,
              )
            }
          }
        }
      }
    }
  }
})

test("section drives the joinery, purchased timber and upper rail calculation", () => {
  for (const [section, w, t, sag, stress, comparison, price] of [
    ["90 × 35", 90, 35, 0.23522152, 1.04028878, 1373.879579, 1397],
    ["90 × 45", 90, 45, 0.18348073, 0.8169618, 1787.926736, 2095],
    ["70 × 35", 70, 35, 0.49306825, 1.69605304, 816.233251, 1433],
  ] as const) {
    const m = workbench.build({ ...workbench.defaults, section })
    const result = analyse(m, 200)
    close(result.sag, sag)
    close(result.bending, stress)
    close(result.comparison, comparison)
    assert.ok(m.parts.filter((p) => p.material === "pine").every((p) => p.depth === t))
    assert.ok(
      m.cuts.filter((c) => c.material === "pine").every((c) => c.width === w && c.thickness === t),
    )
    assert.equal(m.cuts.find((c) => c.name === "Top joist")?.length, 650 - 2 * t)
    assert.ok(m.cuts.find((c) => c.name === "Shelf")?.detail.includes(`${t + 2} × ${w + 1}`))
    const cost = estimate(m.cuts, section)
    assert.equal(cost.rows.find((row) => row.length === 3600)?.cents, price)
    const stock = cost.plan.filter((item) => item.product.id !== "0148884")
    assert.equal(stock.flatMap((item) => item.cuts).length, m.parts.length - 2)
    for (const { cuts, product } of stock) {
      const needed = cuts.reduce((sum, c) => sum + c.length, 0) + 3 * (cuts.length - 1)
      assert.ok(needed <= product.length)
    }
  }
})
test("stock costs use full prices, including sheet offcuts, kerf and local overrides", () => {
  const cost = estimate(model.cuts, model.section)
  assert.ok(cost.total !== null)
  close(cost.total, 6 * 18.62 + 13.97 + 2 * 53.8)
  const local = estimate(model.cuts, model.section, { "0148884": 6000 })
  assert.ok(local.total !== null)
  close(local.total, cost.total + 12.4)
  for (const [length, count, joins] of [
    [1798, 1, false],
    [1800, 2, false],
    [3600, 2, false],
    [3700, 3, true],
  ] as const) {
    const m = workbench.build({ ...workbench.defaults, length })
    const result = estimate(m.cuts, m.section)
    assert.equal(result.rows.at(-1)?.quantity, count)
    assert.equal(result.joins, joins)
  }
})
