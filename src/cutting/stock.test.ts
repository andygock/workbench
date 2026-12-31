import assert from "node:assert/strict"
import test from "node:test"
import { workbench } from "../design/workbench.ts"
import { defaultStock, estimate, lengths } from "./stock.ts"

const model = workbench.build({ ...workbench.defaults, braces: true })
function plan(stock: number[], kerf = 3) {
  return estimate(model.cuts, model.section, {}, { lengths: stock, kerf })
}

test("a metre rate applies to every length and rounds each purchase unit to cents", () => {
  const cost = estimate(model.cuts, model.section, { [model.section]: 501 })
  assert.deepEqual(
    cost.rows.map((row) => row.cents),
    [1202, 1353, 1503, 1804, 2104, 2405, 2705, 3006, 5140],
  )
})

test("flooring selection sets fitted thickness, sheet layout and unit price", () => {
  for (const [panel, thickness, width, cents] of [
    ["board", 19, 800, 5140],
    ["red800", 22, 800, 7725],
    ["blue600", 25, 600, 9878],
  ] as const) {
    const bench = workbench.build({ ...workbench.defaults, panel, shelfPanel: panel })
    const cost = estimate(bench.cuts, bench.section)
    assert.equal(cost.joins, width === 600)
    assert.equal(cost.sheetPlan[0].stock.width, width)
    assert.equal(cost.sheetPlan[0].product.cents, cents)
    assert.equal(bench.deckMass.toFixed(3), (3 * 0.8 * thickness * 0.68).toFixed(3))
    for (const part of bench.parts.filter((part) => part.material === "board")) {
      assert.equal(part.depth, thickness)
    }
    const local = estimate(bench.cuts, bench.section, { red800: 7000 })
    assert.equal(local.sheetPlan[0].product.cents, panel === "red800" ? 7000 : cents)
  }
})

test("mixed flooring separates purchases, joins, thickness and offcuts", () => {
  const bench = workbench.build({
    ...workbench.defaults,
    panel: "blue600",
    shelfPanel: "board",
    length: 1500,
  })
  const cost = estimate(bench.cuts, bench.section)
  assert.deepEqual(
    cost.sheetPlan.map(({ product }) => product.id),
    ["blue600", "board"],
  )
  assert.match(cost.joinWarning, /Worktop/)
  assert.doesNotMatch(cost.joinWarning, /Shelf/)
  assert.deepEqual(
    bench.parts.filter((part) => part.material === "board").map((part) => [part.start, part.depth]),
    [
      [925, 25],
      [231, 19],
    ],
  )
  const bought = cost.rows.filter((row) => row.quantity && ["board", "blue600"].includes(row.id))
  assert.deepEqual(
    bought.map((row) => row.cents),
    [9878, 5140],
  )
})

test("own sheets keep fitted parts and loads but exclude sheet purchases and cuts", () => {
  for (const shelf of [false, true]) {
    const p = { ...workbench.defaults, shelf, depth: 1100 }
    const fitted = workbench.build(p)
    const supplied = workbench.build({ ...p, ownWorktop: true, ownShelf: true })
    assert.deepEqual(supplied.parts, fitted.parts)
    assert.equal(supplied.mass, fitted.mass)
    assert.equal(supplied.upperMass, fitted.upperMass)
    assert.deepEqual(
      supplied.cuts,
      fitted.cuts.filter((c) => c.material === "pine"),
    )
    const cost = estimate(supplied.cuts, p.section)
    const all = estimate(fitted.cuts, p.section)
    assert.deepEqual(cost.timberPlan, all.timberPlan)
    assert.equal(cost.sheetPlan.length, 0)
    assert.equal(cost.joins, false)
    assert.ok(cost.rows.every((row) => row.id !== "board"))
    assert.equal(
      cost.total,
      all.rows
        .filter((row) => row.id !== "board")
        .reduce((sum, row) => sum + row.cents * row.quantity, 0) / 100,
    )
  }
})

test("each supplied panel excludes only its own cuts and costs", () => {
  const p = { ...workbench.defaults, panel: "blue600" as const, length: 1500 }
  const fitted = workbench.build(p)
  for (const ownWorktop of [true, false]) {
    const bench = workbench.build({ ...p, ownWorktop, ownShelf: !ownWorktop })
    assert.deepEqual(bench.parts, fitted.parts)
    assert.equal(bench.mass, fitted.mass)
    const cost = estimate(bench.cuts, bench.section)
    assert.deepEqual(
      cost.sheetPlan.map((item) => item.product.id),
      [ownWorktop ? "board" : "blue600"],
    )
    assert.equal(cost.joins, !ownWorktop)
    const timber = cost.timberPlan.reduce((sum, item) => sum + item.product.cents, 0)
    assert.equal(cost.total, (timber + (ownWorktop ? 5140 : 9878)) / 100)
  }
})

test("timber selection constrains both purchases and prices", () => {
  assert.deepEqual(defaultStock.lengths, [2400, 3000, 3600, 4800])
  for (const selection of [[], [2400], [2400, 2700]]) {
    const result = plan(selection)
    assert.ok(result.error)
    assert.equal(result.total, null)
    assert.equal(result.loss.overall, null)
    assert.equal(result.timberPlan.length, 0)
  }
  for (const length of lengths.filter((l) => l >= 3000)) {
    const result = plan([length])
    assert.equal(result.error, null)
    assert.ok(result.timberPlan.every((l) => l.stock.length === length))
    const bought = result.rows.filter((r) => r.quantity)
    assert.equal(bought.length, 2)
    assert.equal(bought[0].length, length)
    assert.equal(result.total, (bought[0].cents * result.timberPlan.length + 2 * 5140) / 100)
  }
})

test("loss covers the final saw cut, offcuts and both materials by volume", () => {
  const { loss } = plan(defaultStock.lengths)
  assert.equal(loss.timber.saw, 90)
  assert.equal(loss.sheets.saw, (800 * 2 + 3000) * 3)
  assert.equal(loss.sheets.offcuts, 597 * 800 * 2 + 147 * 3000)
  assert.equal(loss.timber.percent.toFixed(2), "2.57")
  assert.equal(loss.sheets.percent.toFixed(2), "24.48")
  const total = 32400 * 90 * 35 + 2 * 3600 * 800 * 19
  const used = 31567.2806593 * 90 * 35 + 3000 * (800 + 650) * 19
  assert.equal(loss.overall?.toFixed(4), (100 * (1 - used / total)).toFixed(4))
  const exact = plan([3000]).timberPlan.find((l) => l.cuts[0].name === "Top rail")
  assert.equal(exact?.saw.length, 0)
  assert.equal(exact?.offcuts.length, 0)
})

test("kerf changes the number of sheets and timber lengths required at exact fits", () => {
  const small = workbench.build({ ...workbench.defaults, length: 1800 })
  const calculate = (kerf: number) =>
    estimate(
      small.cuts.filter((c) => c.material === "board" || c.name === "Top rail"),
      small.section,
      {},
      { kerf, lengths: [3600] },
    )
  assert.equal(calculate(0).plan.length, 2)
  assert.equal(calculate(3).plan.length, 4)
})

test("six 598 mm joists fit a 3600 mm length with five 2.4 mm kerfs", () => {
  const m = workbench.build({
    ...workbench.defaults,
    length: 3600,
    depth: 818,
    braces: false,
    topSpacing: 150,
    shelfSpacing: 150,
  })
  const calculate = (kerf: number) => estimate(m.cuts, m.section, {}, { lengths: [3600], kerf })
  const result = calculate(2.4)
  assert.equal(result.timberPlan.length, 15)
  assert.equal(result.total, 362)
  const full = result.timberPlan.filter((item) => item.cuts.length === 6)
  assert.equal(full.length, 7)
  for (const item of full) {
    assert.ok(item.cuts.every((cut) => cut.length === 598))
    assert.equal(item.saw.length, 5)
    assert.equal(item.offcuts.length, 0)
  }
  assert.equal(calculate(2.5).timberPlan.length, 17)
})

test("diagram rectangles partition each stock item without gaps or overlap", () => {
  for (const length of [1400, 3000, 4600]) {
    const design = workbench.build({
      ...workbench.defaults,
      length,
      depth: length === 4600 ? 1300 : 800,
    })
    for (const kerf of [0, 2.4, 3, 10]) {
      const result = estimate(design.cuts, design.section, {}, { lengths, kerf })
      for (const layout of result.plan) {
        const regions = [...layout.cuts, ...layout.saw, ...layout.offcuts]
        const { width, length } = layout.stock
        const area = regions.reduce((n, r) => n + r.length * r.width, 0)
        assert.ok(Math.abs(area - width * length) < 1e-6)
        for (const [i, r] of regions.entries()) {
          assert.ok(
            r.x >= 0 &&
              r.y >= 0 &&
              r.x + r.length <= length + 1e-6 &&
              r.y + r.width <= width + 1e-6,
          )
          for (const b of regions.slice(0, i)) {
            assert.ok(
              r.x + r.length <= b.x + 1e-6 ||
                b.x + b.length <= r.x + 1e-6 ||
                r.y + r.width <= b.y + 1e-6 ||
                b.y + b.width <= r.y + 1e-6,
            )
          }
        }
      }
    }
  }
})
