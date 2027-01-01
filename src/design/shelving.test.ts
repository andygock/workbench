import assert from "node:assert/strict"
import test from "node:test"
import { strFromU8, unzipSync } from "fflate"
import { canonicalBase, readConfiguration, shareUrl } from "../app/config.ts"
import { estimate } from "../cutting/stock.ts"
import { report } from "../exports/report.ts"
import { solidcraft } from "../exports/solidcraft.ts"
import { geometry } from "../viewer/geometry.ts"
import type template from "./shelving.json"
import { shelving } from "./shelving.ts"
import { workbench } from "./workbench.ts"

test("all assembled bounds match the Shelving.sc preview meshes in millimetres", () => {
  const measured: Record<string, number[]> = {
    "Left front post": [0.0, 0.0, 0.0, 35.0, 70.0, 2000.0],
    "Left rear post": [0.0, 310.0, 0.0, 35.0, 380.0, 2000.0],
    "Right front post": [1205.0, 0.0, 0.0, 1240.0, 70.0, 2000.0],
    "Right rear post": [1205.0, 310.0, 0.0, 1240.0, 380.0, 2000.0],
    "Left bearer 1": [25.0, 0.0, 26.0, 60.0, 345.0, 96.0],
    "Right bearer 1": [1180.0, 0.0, 26.0, 1215.0, 345.0, 96.0],
    "Rear rail 1": [25.0, 345.0, 26.0, 1215.0, 380.0, 96.0],
    "Deck 1": [37.0, 0.0, 96.0, 1203.0, 380.0, 115.0],
    "Left bearer 2": [25.0, 0.0, 497.25, 60.0, 345.0, 567.25],
    "Left bearer 3": [25.0, 0.0, 968.5, 60.0, 345.0, 1038.5],
    "Left bearer 4": [25.0, 0.0, 1439.75, 60.0, 345.0, 1509.75],
    "Left bearer 5": [25.0, 0.0, 1911.0, 60.0, 345.0, 1981.0],
    "Right bearer 2": [1180.0, 0.0, 497.25, 1215.0, 345.0, 567.25],
    "Right bearer 3": [1180.0, 0.0, 968.5, 1215.0, 345.0, 1038.5],
    "Right bearer 4": [1180.0, 0.0, 1439.75, 1215.0, 345.0, 1509.75],
    "Right bearer 5": [1180.0, 0.0, 1911.0, 1215.0, 345.0, 1981.0],
    "Rear rail 2": [25.0, 345.0, 497.25, 1215.0, 380.0, 567.25],
    "Rear rail 3": [25.0, 345.0, 968.5, 1215.0, 380.0, 1038.5],
    "Rear rail 4": [25.0, 345.0, 1439.75, 1215.0, 380.0, 1509.75],
    "Rear rail 5": [25.0, 345.0, 1911.0, 1215.0, 380.0, 1981.0],
    "Deck 2": [37.0, 0.0, 567.25, 1203.0, 380.0, 586.25],
    "Deck 3": [37.0, 0.0, 1038.5, 1203.0, 380.0, 1057.5],
    "Deck 4": [37.0, 0.0, 1509.75, 1203.0, 380.0, 1528.75],
    "Deck 5": [37.0, 0.0, 1981.0, 1203.0, 380.0, 2000.0],
    "Rising strap": [0.3417, 380.0, 147.9546, 1239.6583, 381.0, 1852.0454],
    "Falling strap": [0.3417, 381.0, 147.9546, 1239.6583, 382.0, 1852.0454],
  }
  const model = shelving.build({ ...shelving.defaults, shelfCount: 5 })
  assert.equal(model.parts.length, Object.keys(measured).length)
  for (const [i, part] of model.parts.entries()) {
    const mesh = geometry(part)
    const bounds = mesh.boundingBox
    assert.ok(bounds)
    const { label } = model.members[i]
    const actual = [...bounds.min.toArray(), ...bounds.max.toArray()]
    for (const [j, n] of actual.entries()) {
      assert.ok(
        Math.abs(n + (j % 3 === part.axis ? part.start : 0) - measured[label][j]) < 0.001,
        label,
      )
    }
    mesh.dispose()
  }
  assert.equal(model.pitch, 471.25)
  assert.equal(model.opening.height, 382.25)
  assert.deepEqual(model.parts[0].profile.slice(2, 6), [
    [35, 26],
    [25, 26],
    [25, 96],
    [35, 96],
  ])
  const cost = estimate(model.cuts, model.section)
  assert.equal(cost.pine, 17.4)
  assert.equal(cost.board, 2.2154)
  assert.ok(cost.total)
})

test("front rails shorten bearers and follow the active SolidCraft configuration", () => {
  for (const frontRails of [true, false]) {
    const p = {
      ...shelving.defaults,
      frontRails,
      shelfCount: 8,
      section: "90 × 45" as const,
      panel: "red800" as const,
    }
    const model = shelving.build(p)
    assert.equal(model.levels.at(-1)?.deck, p.height)
    assert.equal(model.cuts.find((c) => c.name === "Rail")?.quantity, frontRails ? 16 : 8)
    assert.equal(model.cuts.find((c) => c.name === "Bearer")?.length, frontRails ? 290 : 335)
    const raw = strFromU8(unzipSync(solidcraft(p, 200))["document.json"])
    assert.match(raw, /"55":13491087673714767871/)
    const doc: typeof template = JSON.parse(raw)
    assert.equal(doc.configs.active, frontRails ? "Front rails" : "Open front")
    for (const f of doc.features.filter((f) => f.name.startsWith("Front rail")))
      assert.equal(f.suppressed, !frontRails)
    for (const [name, value] of Object.entries({
      FrontRails: Number(frontRails),
      Board: 22,
      Stock: 45,
      Face: 90,
      ShelfCount: 8,
    }))
      assert.equal(doc.params.find((p) => p.name === name)?.expr, String(value))
  }
})

test("Workbench is the default and old bookmarks retain their parameters", () => {
  assert.equal(workbench.name, "Workbench")
  assert.deepEqual(readConfiguration(canonicalBase).p, workbench.defaults)
  const legacy = readConfiguration(`${canonicalBase}?design=garage-workbench&length=2222`)
  assert.deepEqual(legacy.p, { ...workbench.defaults, length: 2222 })
  assert.equal(new URL(shareUrl(canonicalBase, legacy)).searchParams.get("design"), "workbench")
})

test("Shelving links apply CAD defaults, constrain inputs and exclude bench analyses", () => {
  const base = `${canonicalBase}?design=shelving`
  const defaults = readConfiguration(base)
  assert.deepEqual(defaults.p, shelving.defaults)
  assert.equal(defaults.p.shelfCount, 6)
  assert.deepEqual(readConfiguration(`${base}&bay=0&shelfCount=1&height=0&tab=fasteners`), defaults)
  const custom = readConfiguration(
    base +
      "&shelfCount=7&bay=1500&frontRails=1&section=90x35&tab=mark-out&panel=red800&gap=0&seat=11&toe=30",
  )
  assert.equal(custom.page, "Mark-out")
  assert.deepEqual(custom.p, {
    ...shelving.defaults,
    shelfCount: 7,
    bay: 1500,
    frontRails: true,
    section: "90 × 35",
    panel: "red800",
    gap: 0,
    seat: 11,
    toe: 30,
  })
  const link = shareUrl(canonicalBase, custom)
  assert.deepEqual(readConfiguration(link), custom)
  assert.doesNotMatch(link, /payload|worktop/i)
  const pdf = report(custom, link)
  assert.ok(pdf.getNumberOfPages() >= 6)
  assert.equal(
    Buffer.from(pdf.output("arraybuffer")).toString("latin1").split(link).length - 1,
    pdf.getNumberOfPages(),
  )
})
