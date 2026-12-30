import assert from "node:assert/strict"
import test from "node:test"
import { canonicalBase, readConfiguration, shareUrl } from "../app/config.ts"
import { type Section, sections, workbench } from "../design/workbench.ts"
import { frontView, joistPlans, positionRows, sideView, topView } from "./markout.ts"

test("default cumulative marks match the CAD stations including the inset final joist", () => {
  const model = workbench.build(workbench.defaults)
  const { stations, t, top } = model.layout
  assert.deepEqual(
    positionRows(stations, t).map((row) => row[1]),
    ["0.0", "988.3", "1976.7", "2965.0"],
  )
  assert.deepEqual(
    positionRows(top, t).map((row) => row[1]),
    ["35.0", "529.2", "1023.3", "1517.5", "2011.7", "2505.8", "2930.0"],
  )
  assert.equal(joistPlans(model).length, 1)
  const config = readConfiguration(`${canonicalBase}?tab=mark-out`)
  assert.equal(config.page, "Mark-out")
  assert.equal(readConfiguration(shareUrl(canonicalBase, config)).page, "Mark-out")
})

test("frame marks use the same geometry and support span as the rail calculator", () => {
  for (const section of Object.keys(sections) as Section[]) {
    for (const pairs of [0, 1, 2, 3, 4]) {
      for (const length of [1200, 1250, 1400, 1700, 3000, 4800]) {
        const p = {
          ...workbench.defaults,
          section,
          pairs,
          length,
          end: 200,
          topSpacing: 150,
          shelfSpacing: 550,
        }
        const m = workbench.build(p)
        const { t, leg, stations, top, shelf } = m.layout
        assert.equal(m.fl, length - 400)
        assert.equal(stations.length, pairs + 2)
        const legs = m.parts.filter(
          (part) => part.axis === 0 && part.profile.some(([, z]) => z === 0),
        )
        assert.deepEqual(
          legs.map((part) => part.start),
          stations.flatMap((x) => [x, x]),
        )
        for (let i = 1; i < stations.length; i++)
          assert.ok(Math.abs(stations[i] - stations[i - 1] - m.pitch) < 1e-8)
        assert.ok(shelf)
        for (const [positions, z, max] of [
          [top, leg, p.topSpacing],
          [shelf, p.shelfTop - 19, p.shelfSpacing],
        ] as const) {
          const actual = m.parts.filter(
            (part) => part.axis === 0 && part.profile.length === 4 && part.profile[2][1] === z,
          )
          assert.deepEqual(
            actual.map((part) => part.start),
            positions,
          )
          assert.equal(positions.at(-1), m.fl - 2 * t)
          for (const [i, x] of positions.entries()) {
            assert.ok(stations.every((offset) => Math.abs(x - offset) >= t - 1e-7))
            if (i > 0) {
              const distance = x - positions[i - 1]
              assert.ok(distance >= t - 1e-7 && distance <= max + 1e-7)
            }
          }
        }
        for (const drawing of [frontView(m), sideView(m), topView(m, top)]) {
          for (const item of drawing.elements)
            if (item.kind === "label") {
              assert.ok(
                item.at[0] >= 0 &&
                  item.at[0] <= 178 &&
                  item.at[1] >= 0 &&
                  item.at[1] <= drawing.height,
              )
            }
        }
      }
    }
  }
})
test("separate shelf layouts appear only when fitted and different", () => {
  const p = { ...workbench.defaults, shelfSpacing: 300 }
  assert.deepEqual(
    joistPlans(workbench.build(p)).map((plan) => plan.title),
    ["Top", "Shelf"],
  )
  assert.deepEqual(
    joistPlans(workbench.build({ ...p, shelf: false })).map((plan) => plan.title),
    ["Top"],
  )
})
