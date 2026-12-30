import assert from "node:assert/strict"
import test from "node:test"
import { frameDrawing } from "../drawings/frameDrawing.ts"
import { continuousRail, frameEstimates, frameLoads } from "./frameLoads.ts"
import { type Section, sections, workbench } from "./workbench.ts"

function close(value: number, reference: number, tolerance = 1e-6) {
  assert.ok(Math.abs(value - reference) < tolerance, `${value} differs from ${reference}`)
}

test("open front spans both end legs while the rear keeps intermediate supports", () => {
  const desk = workbench.build({ ...workbench.defaults, openFront: true })
  const loads = frameLoads(desk, 200)
  assert.equal(desk.frontSpan, 2965)
  assert.deepEqual(
    loads.rails.map((r) => r.reactions.length),
    [2, 4],
  )
  assert.deepEqual(
    loads.reactions.slice(1, -1).map((r) => r.front),
    ["-", "-"],
  )
  close(
    loads.rails.flatMap((r) => r.reactions).reduce((a, b) => a + b, 0),
    (200 + desk.upperMass) * 9.81,
  )
})

test("simple and continuous spans match classical beam solutions", () => {
  const l = 1000,
    q = 2,
    p = 300
  const uniform = continuousRail(l, 1, q, [])
  close(uniform.moment, (q * l ** 2) / 8)
  close(uniform.midspan, (5 * q * l ** 4) / 384)
  close(uniform.peakShear, (q * l) / 2)
  const point = { x: l / 2, force: p }
  const single = continuousRail(l, 1, 0, [point])
  close(single.moment, (p * l) / 4)
  close(single.midspan, (p * l ** 3) / 48)
  const double = continuousRail(l, 2, q, [])
  close(double.support[1], (-q * l ** 2) / 8)
  close(double.reactions[0], (3 * q * l) / 8)
  close(double.reactions[1], (5 * q * l) / 4)
  close(continuousRail(l, 2, 0, [point, { x: 1.5 * l, force: p }]).support[1], (-3 * p * l) / 16)
})

test("leg reactions balance gravity and transverse moment across sections and leg layouts", () => {
  for (const section of Object.keys(sections) as Section[])
    for (const pairs of [0, 1, 2, 3, 4])
      for (const front of [25, 75, 125]) {
        const model = workbench.build({ ...workbench.defaults, section, pairs, front, end: 100 })
        const [a, b] = frameLoads(model, 200).rails.map((r) =>
          r.reactions.reduce((x, y) => x + y, 0),
        )
        close(a + b, (200 + model.upperMass) * 9.81)
        close(
          (a - b) * (model.layout.fd - model.layout.t),
          (200 + model.deckMass) * 9.81 * (front - 75),
        )
      }
})

test("upper frame estimates factor self-weight separately and switch governing mode on a long span", () => {
  const m = workbench.build(workbench.defaults)
  const { failure, working } = frameEstimates(m)
  assert.ok(failure && working)
  assert.equal(failure.mode, "Joist end connection")
  close(frameLoads(m, failure.kg).joint, 565.2, 0.01)
  close(1.2 * frameLoads(m, (working.kg * 1.5) / 1.2).joint, 565.2 * 0.7 * 0.57, 0.01)
  const long = workbench.build({ ...workbench.defaults, pairs: 0, length: 4800 })
  assert.equal(frameEstimates(long).failure?.mode, "Rail bending")
})

test("all five limits are listed independently with only the controlling payloads highlighted", () => {
  const { rows } = frameEstimates(workbench.build(workbench.defaults))
  assert.deepEqual(
    rows.map((r) => [r.name, r.failure, r.working]),
    [
      ["Joist end connection", "926 kg", "225 kg"],
      ["Rail bending", "5,602 kg", "1,465 kg"],
      ["Joist bending", "9,418 kg", "2,484 kg"],
      ["Beam shear", "4,514 kg", "1,177 kg"],
      ["Rail seat bearing", "6,921 kg", "1,816 kg"],
    ],
  )
  assert.deepEqual(
    rows.filter((r) => r.governsFailure || r.governsWorking),
    [rows[0]],
  )
  assert.ok(rows[0].governsFailure && rows[0].governsWorking)
})

test("frame views contain only bounded linework and ignore sheets", () => {
  const { parts } = workbench.build(workbench.defaults)
  for (const back of [true, false]) {
    const view = frameDrawing(parts, back, 99)
    assert.deepEqual(
      view,
      frameDrawing(
        parts.filter((p) => p.material !== "board"),
        back,
        99,
      ),
    )
    assert.ok(view.elements.length > 100)
    const keys = new Set()
    for (const e of view.elements) {
      assert.equal(e.kind, "line")
      keys.add(`${e.from}-${e.to}`)
      for (const [x, y] of [e.from, e.to]) assert.ok(x >= 0 && x <= 178 && y >= 0 && y <= 99)
    }
    assert.equal(keys.size, view.elements.length)
  }
})
test("round displayed forces to whole newtons without changing mark-out precision or internal forces", () => {
  const model = workbench.build(workbench.defaults)
  const loads = frameLoads(model, 200)
  assert.equal(loads.values["Vertical force at one joist end"], "140 N")
  assert.equal(loads.values["Mean shear per nail (assumed pair)"], "70 N")
  assert.equal(frameEstimates(model).rows[0].limit, "565 N")
  assert.deepEqual(loads.reactions[0], { centre: "17.5", front: "172", rear: "172" })
  close(loads.joint, 139.61969467)
})
