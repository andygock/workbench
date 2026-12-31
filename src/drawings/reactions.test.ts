import assert from "node:assert/strict"
import test from "node:test"
import { frameLoads } from "../design/frameLoads.ts"
import { workbench } from "../design/workbench.ts"
import { appliedView, reactionViews } from "./reactions.ts"

test("identical reactions share one elevation with measured leg spacing", () => {
  const model = workbench.build(workbench.defaults)
  for (const loads of [
    frameLoads(model, 200),
    frameLoads(model, 50, { kind: "point", joist: 1 }),
    frameLoads(model, 50, { kind: "shelf" }),
  ]) {
    const views = reactionViews(model, loads.rails)
    assert.equal(views.length, 1)
    assert.equal(
      views[0].view.elements.filter((e) => e.kind === "label" && e.value === "988.3 mm").length,
      3,
    )
  }
  assert.equal(
    reactionViews(model, [{ reactions: [1, 2, 3, 4] }, { reactions: [1, 2, 3, 5] }]).length,
    2,
  )
})
test("open front keeps end supports and shares signed force scale with rear", () => {
  const model = workbench.build({ ...workbench.defaults, openFront: true })
  const views = reactionViews(model, [{ reactions: [100, 200] }, { reactions: [-50, 0, 100, 100] }])
  const [front, rear] = views.map(({ view }) =>
    view.elements.flatMap((e) =>
      e.kind === "line" && e.weight && e.from[0] === e.to[0]
        ? [{ x: e.from[0], length: e.from[1] - e.to[1], weight: e.weight }]
        : [],
    ),
  )
  assert.equal(front.length, 2)
  assert.equal(rear.length, 3)
  assert.equal(front[0].x, rear[0].x)
  assert.equal(front[1].x, rear[2].x)
  assert.ok(front[1].weight > front[0].weight)
  assert.deepEqual(
    [...front, ...rear].map((a) => a.length),
    [9, 18, -4.5, 9, 9],
  )
  assert.match(views[1].title, /-50 N, 0 N/)
})

test("panel diagrams distinguish distributed, concentrated and zero payloads", () => {
  const model = workbench.build({ ...workbench.defaults, end: 200 })
  function diagram(loads: ReturnType<typeof frameLoads>) {
    const { title, view } = appliedView(model, loads.applied)
    const arrows = view.elements.flatMap((e) =>
      e.kind === "line" && e.from[0] === e.to[0] ? [e] : [],
    )
    assert.ok(arrows.every((e) => e.to[1] > e.from[1]))
    return { title, arrows }
  }
  const top = diagram(frameLoads(model, 200))
  assert.match(top.title, /0.654 kN.m · 1962 N total/)
  assert.ok(top.arrows.length > 2)
  const shelf = diagram(frameLoads(model, 200, { kind: "shelf" }))
  assert.match(shelf.title, /0.755 kN.m/)
  assert.ok(shelf.arrows[0].from[0] > top.arrows[0].from[0])
  const point = diagram(frameLoads(model, 50, { kind: "point", joist: 0 }))
  assert.match(point.title, /490.5 N · Joist 1 · 52.5 mm/)
  assert.equal(point.arrows.length, 1)
  assert.ok(Math.abs(point.arrows[0].from[0] - (4 + (252.5 * 170) / 3000)) < 1e-8)
  assert.equal(diagram(frameLoads(model, 0)).arrows.length, 0)
})
