import assert from "node:assert/strict"
import test from "node:test"
import { frameLoads } from "./frameLoads.ts"
import { comparisons, criticalMembers } from "./scenarios.ts"
import { workbench } from "./workbench.ts"

function close(a: number, b: number) {
  assert.ok(Math.abs(a - b) < 1e-7, `${a} differs from ${b}`)
}
function total(loads: ReturnType<typeof frameLoads>) {
  return loads.rails.flatMap((r) => r.reactions).reduce((sum, v) => sum + v, 0)
}

test("point case adds PL/4 and PL³/48EI only to the chosen joist", () => {
  const model = workbench.build(workbench.defaults)
  const dead = frameLoads(model, 0)
  const result = frameLoads(model, 50, { kind: "point", joist: 2 })
  const p = 50 * 9.81
  const span = 580
  const ei = (10000 * 35 * 90 ** 3) / 12
  close(total(result) - total(dead), p)
  close(result.points[2].force - dead.points[2].force, p / 2)
  close(result.points[2].moment - dead.points[2].moment, (p * span) / 4)
  close(result.points[2].sag - dead.points[2].sag, (p * span ** 3) / (48 * ei))
  assert.deepEqual(result.points[1], dead.points[1])
  const critical = criticalMembers(model, result, "Top")
  assert.deepEqual(
    critical.indices.map((i) => model.parts[i].start),
    [model.layout.top[2]],
  )
  assert.throws(() => frameLoads(model, 50, { kind: "point", joist: -1 }), RangeError)
})
test("independent shelf load uses lower spacing, net sheet mass and open front supports", () => {
  const model = workbench.build({
    ...workbench.defaults,
    openFront: true,
    ownShelf: true,
    shelfSpacing: 300,
  })
  const result = frameLoads(model, 100, { kind: "shelf" })
  const positions = model.layout.shelf
  assert.ok(positions)
  assert.deepEqual(
    result.points.map((p) => p.x),
    positions,
  )
  assert.equal(result.rails[0].reactions.length, 2)
  close(
    total(result),
    9.81 * (100 + model.shelfMass + 2 * model.railMass + positions.length * model.joistMass),
  )
  const dead = frameLoads(model, 0, { kind: "shelf" })
  const delta = result.points[1].force - dead.points[1].force
  close(
    result.points[1].sag - dead.points[1].sag,
    (5 * 2 * delta * 580 ** 3) / (384 * ((10000 * 35 * 90 ** 3) / 12)),
  )
  assert.throws(
    () =>
      frameLoads(workbench.build({ ...workbench.defaults, shelf: false }), 0, { kind: "shelf" }),
    RangeError,
  )
})
test("fitted members stay aligned with geometry across purchases and optional features", () => {
  for (const shelf of [true, false])
    for (const ownWorktop of [true, false])
      for (const openFront of [true, false]) {
        const m = workbench.build({
          ...workbench.defaults,
          shelf,
          ownWorktop,
          ownShelf: true,
          openFront,
          braces: true,
        })
        assert.equal(m.members.length, m.parts.length)
        assert.equal(new Set(m.members.map((member) => member.label)).size, m.parts.length)
        for (const [i, { cut, index }] of m.members.entries()) {
          assert.equal(cut.material, m.parts[i].material)
          if (cut.name === "Top joist") close(m.parts[i].start, m.layout.top[index])
          if (cut.name === "Worktop") assert.equal(m.cuts.includes(cut), !ownWorktop)
          if (cut.name === "Shelf") assert.ok(!m.cuts.includes(cut))
        }
      }
})
test("comparison baseline reproduces the selected design", () => {
  const rows = comparisons(workbench.defaults, 200)
  const base = frameLoads(workbench.build(workbench.defaults), 200)
  close(rows[0].sag, base.sag)
  assert.ok(rows.some((row) => row.sag < base.sag))
})
