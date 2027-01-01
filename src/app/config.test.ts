import assert from "node:assert/strict"
import test from "node:test"
import { minimumHeight, setShelf, workbench } from "../design/workbench.ts"
import { report } from "../exports/report.ts"
import {
  type Configuration,
  canonicalBase,
  readConfiguration as readAnyConfiguration,
  repositoryUrl,
  shareUrl,
} from "./config.ts"

function readConfiguration(url: string) {
  const config = readAnyConfiguration(url)
  const { p } = config
  assert.ok("length" in p)
  return { ...config, p }
}
const defaults = readConfiguration(canonicalBase)
const custom: Configuration = {
  p: {
    panel: "red800",
    shelfPanel: "blue600",
    length: 4800,
    depth: 1500,
    height: 1300,
    pairs: 4,
    shelf: false,
    openFront: true,
    ownWorktop: true,
    ownShelf: false,
    braces: true,
    section: "70 × 35",
    front: 20,
    rear: 40,
    end: 30,
    shelfTop: 300,
    topSpacing: 150,
    shelfSpacing: 200,
  },
  stock: { kerf: 2.4, lengths: [2700, 5400, 6000] },
  prices: {},
  payload: 0,
  page: "Cutting plan",
  view: { style: "hidden", exploded: true, dims: false, showSheets: false },
}
test("default design uses a stable address and unknown designs cannot silently change", () => {
  assert.equal(defaults.view.style, "lines")
  assert.equal(readConfiguration(`${canonicalBase}?style=invalid`).view.style, "lines")
  assert.equal(readConfiguration(`${canonicalBase}?style=wood`).view.style, "wood")
  assert.equal(readConfiguration(`${canonicalBase}?style=lines`).view.style, "lines")
  assert.equal(readConfiguration(`${canonicalBase}?panel=red800`).p.shelfPanel, "red800")
  const legacy = readConfiguration(`${canonicalBase}?ownSheets=1`).p
  assert.ok(legacy.ownWorktop && legacy.ownShelf)
  assert.deepEqual(defaults.p, workbench.defaults)
  const query = new URL(shareUrl(canonicalBase, defaults)).searchParams
  assert.equal(query.get("design"), workbench.id)
  for (const key of [
    ...Object.keys(defaults.p),
    "stock",
    "kerf",
    "payload",
    "tab",
    "exploded",
    "sheets",
    "style",
    "dims",
  ])
    assert.ok(query.has(key), key)
  assert.throws(() => readConfiguration(`${canonicalBase}?design=other`), /Unknown design/)
})
test("legacy 600 mm REDtongue links keep the 22 mm thickness on either panel", () => {
  const top = readConfiguration(`${canonicalBase}?panel=red600&shelfPanel=board`).p
  assert.equal(top.panel, "red800")
  assert.equal(top.shelfPanel, "board")
  const shelf = readConfiguration(`${canonicalBase}?shelfPanel=red600`).p
  assert.equal(shelf.panel, "board")
  assert.equal(shelf.shelfPanel, "red800")
})

test("links ignore legacy prices and omit local price edits and costs", () => {
  const legacy = `${canonicalBase}?price-0148884=0&price-8030953=1100&cost=42`
  assert.deepEqual(readConfiguration(legacy), defaults)
  const edited = { ...defaults, prices: { board: 0, "70 × 35": 1100 } }
  const link = shareUrl(legacy, edited)
  assert.equal(link, shareUrl(canonicalBase, defaults))
  assert.doesNotMatch(link, /price|cost/i)
})
test("configuration links round trip zero values, visibility and purchasing options", () => {
  for (const config of [custom, { ...custom, stock: { kerf: 0, lengths: [] } }, defaults]) {
    const url = shareUrl(canonicalBase, config)
    assert.deepEqual(readConfiguration(url), config)
    assert.equal(shareUrl(canonicalBase, readConfiguration(url)), url)
    assert.equal(new URL(shareUrl("http://localhost:5173/", config)).hostname, "localhost")
  }
})
test("a removed shelf allows a shorter bench and only clamps when refitted", () => {
  const fitted = { ...defaults.p, shelfTop: 600 }
  assert.equal(minimumHeight(fitted), 910)
  const removed = setShelf(fitted, false)
  assert.equal(minimumHeight(removed), 650)
  assert.deepEqual(setShelf(removed, true), fitted)
  const p = { ...removed, height: 800 }
  const restored = readConfiguration(shareUrl(canonicalBase, { ...defaults, p })).p
  assert.deepEqual(restored, p)
  const refitted = setShelf(restored, true)
  assert.equal(refitted.shelfTop, 490)
  assert.equal(minimumHeight(refitted), 800)
})

test("invalid URL values cannot generate unbounded or negative geometry", () => {
  const { p, prices, stock } = readConfiguration(
    `${canonicalBase}?depth=500&front=300&rear=285&height=650&shelfTop=1100&length=Infinity&section=bad&pairs=-1&topSpacing=0&kerf=-2&price-abc=12&price-0148884=-1`,
  )
  assert.ok(p.depth - p.front - p.rear >= 400)
  assert.ok(p.shelfTop <= p.height - 310)
  assert.equal(p.length, 3000)
  assert.equal(p.pairs, 2)
  assert.equal(p.section, "90 × 35")
  assert.equal(p.topSpacing, 600)
  assert.equal(stock.kerf, 3)
  assert.deepEqual(prices, {})
})
test("PDF exports the canonical URL and repository link on each A4 page", () => {
  const link = shareUrl(canonicalBase, custom)
  const pdf = report(custom, link)
  const bytes = Buffer.from(pdf.output("arraybuffer"))
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-")
  assert.ok(pdf.getNumberOfPages() >= 7)
  assert.equal((bytes.toString("latin1").match(/\/Subtype \/Image/g) ?? []).length, 2)
  const raw = bytes.toString("latin1")
  for (const url of [link, repositoryUrl])
    assert.equal(raw.split(url).length - 1, pdf.getNumberOfPages())
  assert.doesNotMatch(raw, /localhost/)
})
