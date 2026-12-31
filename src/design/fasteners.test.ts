import assert from "node:assert/strict"
import test from "node:test"
import { canonicalBase, readConfiguration, shareUrl } from "../app/config.ts"
import { fixingMarks, nailSection } from "../drawings/fixings.ts"
import type { Part, XYZ } from "./design.ts"
import { fixingDefaults, fixingPlan, jointShear, racking } from "./fasteners.ts"
import { frameLoads } from "./frameLoads.ts"
import { type Section, sections, workbench } from "./workbench.ts"

function contains(part: Part, point: XYZ) {
  if (point[part.axis] < part.start || point[part.axis] > part.start + part.depth) return false
  const [x, y] = point.filter((_, i) => i !== part.axis)
  let inside = false
  for (const [i, [a, b]] of part.profile.entries()) {
    const [c, d] = part.profile[(i + 1) % part.profile.length]
    if (b > y !== d > y && x < a + ((c - a) * (y - b)) / (d - b)) inside = !inside
  }
  return inside
}

test("head and final embedment lie in the actual mating solids across frame layouts", () => {
  for (const section of Object.keys(sections) as Section[])
    for (const openFront of [false, true])
      for (const shelf of [false, true])
        for (const pilot of [false, true]) {
          const m = workbench.build({
            ...workbench.defaults,
            section,
            openFront,
            shelf,
            ownShelf: true,
            braces: true,
            ownWorktop: true,
            shelfSpacing: 350,
          })
          const plan = fixingPlan(m, 200, { ...fixingDefaults, pilot })
          assert.equal(
            plan.joints.filter((j) => j.kind === "joist").length,
            2 * (m.layout.top.length + (m.layout.shelf?.length ?? 0)),
          )
          assert.equal(
            plan.joints.filter((j) => j.kind === "seat").length,
            (shelf ? 2 : 1) * (m.layout.stations.length + m.layout.frontStations.length),
          )
          assert.equal(
            plan.count,
            plan.quantities.reduce((sum, row) => sum + row.count, 0),
          )
          for (const j of plan.joints) {
            assert.equal(plan.covered, plan.required)
            assert.ok(j.nails.length)
            if (j.group === "Shelf to rail") {
              const stations = j.name.endsWith("front") ? m.layout.frontStations : m.layout.stations
              for (const nail of j.nails)
                assert.ok(
                  stations.every(
                    (x) => nail.head[0] <= x - 15 || nail.head[0] >= x + m.layout.t + 15,
                  ),
                )
            }
            assert.ok(fixingMarks(j).elements.length)
            for (const n of j.nails) {
              const head = n.head.map((x, i) => x + (n.tip[i] - x) * 0.01) as XYZ
              assert.ok(contains(m.parts[j.parts[0]], head), j.name)
              assert.ok(contains(m.parts[j.parts[1]], n.tip), j.name)
              assert.equal(Math.round(Math.hypot(...n.tip.map((v, i) => v - n.head[i]))), n.length)
              assert.ok(nailSection(n).elements.length)
              assert.ok(!n.issues.includes("Shank collision"), j.name)
            }
          }
        }
})
test("end distances and shear use actual candidate geometry and independent payloads", () => {
  const m = workbench.build(workbench.defaults)
  const options = { ...fixingDefaults, pilot: true, shelfPayload: 80 }
  const { joints } = fixingPlan(m, 200, options)
  const first = joints[0]
  assert.deepEqual(first.nails[0].head, [52.5, 0, 855])
  assert.equal(first.nails[0].embed, 55)
  assert.equal(jointShear(first)?.perNail, frameLoads(m, 200).points[0].force / 2)
  const shelf = joints.find((j) => j.group === "Shelf joist ends")
  assert.ok(shelf)
  assert.equal(shelf.demand, frameLoads(m, 80, { kind: "shelf" }).points[0].force)
  assert.ok(joints.some((j) => j.issues.some((s) => s.includes("17.5 < 28"))))
  const plain = fixingPlan(m, 200, fixingDefaults).joints[0]
  assert.equal(plain.nails[0].head[0], 56)
  assert.equal(jointShear(plain), null)
})
test("diagonal stiffness includes slip and scales linearly with horizontal test force", () => {
  for (const braces of [true, false]) {
    const m = workbench.build({ ...workbench.defaults, braces })
    const plan = fixingPlan(m, 200, fixingDefaults)
    const rows = racking(m, plan.joints, fixingDefaults)
    for (const [i, r] of rows.entries()) {
      if (!braces) {
        assert.equal(r.drift, null)
        continue
      }
      assert.ok(r.stiffness > 0 && r.drift !== null)
      assert.equal(
        r.drift * 2,
        racking(m, plan.joints, { ...fixingDefaults, horizontal: 200 })[i].drift,
      )
      assert.ok(r.stiffness < (2 * 480 ** 1.5 * 2.8 ** 0.8) / 30)
    }
  }
})
test("fastener tab links round-trip without adding local trial settings", () => {
  const c = readConfiguration(canonicalBase)
  const url = shareUrl(canonicalBase, { ...c, page: "Fasteners" })
  assert.equal(readConfiguration(url).page, "Fasteners")
  assert.ok(!url.includes("pilot"))
})

test("compact and long frames retain coverage warnings and do not change the design", () => {
  for (const length of [1200, 4800]) {
    const m = workbench.build({
      ...workbench.defaults,
      length,
      depth: 500,
      front: 50,
      rear: 50,
      end: 200,
      section: "90 × 45",
      pairs: 4,
      topSpacing: 150,
      shelfSpacing: 150,
    })
    const before = structuredClone(m)
    const plan = fixingPlan(m, 0, { ...fixingDefaults, spacing: 100 })
    assert.deepEqual(m, before)
    assert.ok(plan.joints.some((j) => j.issues.length))
    for (const j of plan.joints) {
      if (!j.nails.length) assert.ok(j.issues.includes("No clear fixing positions"))
      for (const n of j.nails) {
        assert.ok(contains(m.parts[j.parts[1]], n.tip))
        assert.ok(n.receiver > n.embed)
      }
    }
  }
})
