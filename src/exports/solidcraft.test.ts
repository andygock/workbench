import assert from "node:assert/strict"
import test from "node:test"
import { strFromU8, unzipSync } from "fflate"
import type template from "../design/solidcraft.json"
import { type Parameters, workbench } from "../design/workbench.ts"
import { solidcraft } from "./solidcraft.ts"

function readDesign(options: Partial<Parameters>) {
  const files = unzipSync(solidcraft({ ...workbench.defaults, ...options }, 150))
  assert.deepEqual(Object.keys(files).sort(), ["container.json", "document.json"])
  assert.equal(JSON.parse(strFromU8(files["container.json"])).format, "solidcraft-container/1")
  const design: typeof template = JSON.parse(strFromU8(files["document.json"]))
  const params = Object.fromEntries(design.params.map((p) => [p.name, p.expr]))
  function feature(name: string) {
    const f = design.features.find((f) => f.name === name)
    assert.ok(f, name)
    return f
  }
  function offsets(name: string) {
    const ids: number[] = feature(name).occurrences ?? []
    return ids.map((id) => design.occurrences.find((o) => o.id === id)?.transform[3][0])
  }
  return { design, params, feature, offsets }
}

test("cache-free SolidCraft export keeps the open front and shelf parametric", () => {
  const { params, feature, offsets } = readDesign({
    length: 2600,
    depth: 720,
    height: 900,
    section: "90 × 45",
    front: 40,
    rear: 60,
    end: 50,
    pairs: 3,
    openFront: true,
    braces: true,
    shelfTop: 270,
    topSpacing: 350,
    ownWorktop: true,
  })
  for (const [name, value] of Object.entries({
    L: 2600,
    D: 720,
    H: 900,
    W: 90,
    T: 45,
    FrontOH: 40,
    RearOH: 60,
    EndOH: 50,
    CentreLegPairs: 3,
    FrontCentreLegsOn: 0,
    BracesOn: 1,
    ShelfOn: 1,
    ShelfTop: 270,
    TopMaxSpacing: 350,
    ShelfMaxSpacing: 600,
    TestPayload: 150,
  })) {
    assert.equal(params[name], String(value), name)
  }
  assert.deepEqual(offsets("Front legs"), [2455])
  assert.deepEqual(offsets("Rear legs"), [613.75, 1227.5, 1841.25, 2455])
  for (const side of ["Front", "Rear"]) {
    const legs = feature(`${side} legs`)
    const notches = feature(`${side} shelf notches`)
    assert.deepEqual(notches.pattern, legs.pattern)
    assert.equal(notches.suppressed, false)
  }
  assert.match(params.RailSag, /FrontSpan/)
  assert.match(params.RailGrossLoad, /FrontSpan/)
  assert.match(params.FlooringMass, /LegCount/)
})

test("4800 mm open-front bench keeps the supplied worktop and omits the lower frame", () => {
  const { feature, offsets } = readDesign({
    length: 4800,
    shelf: false,
    openFront: true,
    ownWorktop: true,
  })
  assert.equal(feature("YELLOWtongue worktop").suppressed, false)
  assert.equal(feature("YELLOWtongue shelf").suppressed, true)
  assert.deepEqual(offsets("Front legs"), [4765])
  assert.equal(offsets("Rear legs").length, 3)
  assert.equal(offsets("Top joist pattern").length, 8)
  assert.deepEqual(offsets("Shelf joist pattern"), [])
})

test("SolidCraft configuration cells and feature suppression agree across exports", () => {
  for (const shelf of [false, true])
    for (const braces of [true, false]) {
      const { design, params, feature } = readDesign({ shelf, braces })
      const { columns, rows } = design.configs
      columns.forEach((column, i) => {
        const expected = column.param
          ? params[column.param]
          : String(design.features.find((f) => f.id === column.suppress)?.suppressed)
        assert.equal(rows[0].cells[i], expected)
      })
      for (const f of design.features.filter((f) => /shelf/i.test(f.name)))
        assert.equal(f.suppressed, !shelf, f.name)
      assert.equal(feature("Outer rear braces").suppressed, !braces)
      assert.equal(params.FrontCentreLegsOn, "1")
    }
})

test("SolidCraft joists match short bays measured after regeneration, including the end inset", () => {
  const options = { section: "90 × 45", pairs: 4, topSpacing: 150, shelfSpacing: 160 } as const
  const tight = readDesign({ ...options, length: 1300 })
  assert.deepEqual(tight.offsets("Top end joist pattern"), [-80.5])
  assert.deepEqual(tight.offsets("Shelf end joist pattern"), [-80.5])
  assert.equal(tight.offsets("Top joist pattern").at(-1), 1004)
  const inset = readDesign({ ...options, length: 1200, end: 200 })
  assert.deepEqual(inset.offsets("Top end joist pattern"), [-151, -302, -453, -604])
  assert.deepEqual(inset.offsets("Shelf end joist pattern"), [])
})

test("the exported deck follows the selected flooring", () => {
  const { params, feature } = readDesign({ panel: "blue600" })
  assert.equal(params.TopDeck, "25")
  assert.equal(params.ShelfDeck, "19")
  assert.equal(feature("YELLOWtongue shelf").height, "ShelfDeck")
  assert.equal(feature("BLUEtongue worktop").suppressed, false)
})
