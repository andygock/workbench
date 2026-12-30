import type { Cut } from "./design.ts"
import type { Section } from "./workbench.ts"

// Bunnings Australia, 30 December 2026. Each entry is [item number, cents per length].
export const lengths = [2400, 2700, 3000, 3600, 4200, 4800, 5400, 6000]
const timber: Record<Section, [number, number][]> = {
  "90 × 35": [
    [8030999, 931],
    [8031000, 1048],
    [8031001, 1164],
    [8031003, 1397],
    [8031005, 1630],
    [8031007, 1862],
    [8031009, 2095],
    [8031011, 2328],
  ],
  "90 × 45": [
    [8031022, 1397],
    [8031023, 1571],
    [8031024, 1746],
    [8031026, 2095],
    [8031028, 2444],
    [8031030, 2794],
    [8031032, 3143],
    [8031034, 3492],
  ],
  "70 × 35": [
    [8030953, 955],
    [8030954, 1075],
    [8030955, 1194],
    [8030957, 1433],
    [8030959, 1672],
    [8030961, 1910],
    [8030963, 2149],
    [8030965, 2388],
  ],
}
const sheet = { length: 3600, width: 800 }
export const defaultStock = { lengths: [2400, 3000, 3600, 4800], kerf: 3 }
export const productIds = new Set([
  ...Object.values(timber)
    .flat()
    .map(([id]) => String(id)),
  "0148884",
])
const base = "https://www.bunnings.com.au/"
type Blank = { name: string; length: number; width: number }
type Product = { id: string; name: string; url: string; length: number; cents: number }
export type Prices = Record<string, number>

function catalogue(section: Section, prices: Prices) {
  const pine = timber[section].map(([id, cents], i) => {
    const length = lengths[i]
    const metres = (length / 1000).toFixed(1)
    return {
      length,
      id: String(id),
      name: `${section} mm · ${metres} m`,
      cents: prices[id] ?? cents,
      url: `${base}${section.replace(" × ", "-x-")}mm-framing-mgp10-h2-blue-pine-${metres.replace(".", "-")}m_p${id}`,
    }
  })
  const board = {
    id: "0148884",
    name: "Yellow Tongue · 3600 × 800 × 19 mm",
    length: sheet.length,
    cents: prices["0148884"] ?? 5380,
    url: `${base}structaflor-general-purpose-19mm-3600-x-800mm-mr-particleboard-yellowtongue_p0148884`,
  }
  return { pine, board }
}

// Fractional kerfs can leave a rounding residue on either side of an exact fit.
function remainder(available: number, required: number) {
  const difference = available - required
  return Math.abs(difference) < 1e-9 ? 0 : difference
}

/** Compare best-fit decreasing plans for each stock length limit. Reprice each
 * packed group using the cheapest available length that accommodates its cuts.
 * This is a feasible estimate, not a guarantee of minimum waste. */
function packTimber(blanks: Blank[], products: Product[], kerf: number) {
  const byPrice = [...products].sort((a, b) => a.cents - b.cents)
  const plans = products
    .filter((p) => remainder(p.length, blanks[0].length) >= 0)
    .map((limit) => {
      const groups: { used: number; cuts: Blank[] }[] = []
      for (const blank of blanks) {
        const fit = groups
          .filter((g) => remainder(limit.length, g.used + kerf + blank.length) >= 0)
          .sort((a, b) => b.used - a.used)[0]
        if (fit) {
          fit.used += kerf + blank.length
          fit.cuts.push(blank)
        } else groups.push({ used: blank.length, cuts: [blank] })
      }
      const items = groups.map((group) => {
        const product = byPrice.find((p) => remainder(p.length, group.used) >= 0) ?? limit
        const layout = createLayout(product, group.cuts[0].width)
        for (const blank of group.cuts) place(layout, 0, blank, kerf)
        return layout
      })
      return { items, cents: items.reduce((sum, item) => sum + item.product.cents, 0) }
    })
  return plans.sort((a, b) => a.cents - b.cents || a.items.length - b.items.length)[0].items
}

export type Rect = { x: number; y: number; length: number; width: number }
function createLayout(product: Product, width: number) {
  const stock = { x: 0, y: 0, length: product.length, width }
  return { product, stock, cuts: [] as (Rect & Blank)[], offcuts: [stock], saw: [] as Rect[] }
}
export type Layout = ReturnType<typeof createLayout>

/** Crosscut the full width first, then rip the isolated piece. The blade can
 * overhang an edge, so only its intersection with the stock counts as loss. */
function place(layout: Layout, index: number, blank: Blank, kerf: number) {
  const [space] = layout.offcuts.splice(index, 1)
  const { x, y } = space
  const { name, length, width } = blank
  layout.cuts.push({ x, y, name, length, width })
  const end = Math.min(kerf, remainder(space.length, length))
  const side = Math.min(kerf, remainder(space.width, width))
  if (end > 0) layout.saw.push({ x: x + length, y, length: end, width: space.width })
  if (side > 0) layout.saw.push({ x, y: y + width, length, width: side })
  const remainingLength = remainder(space.length, length + end)
  const remainingWidth = remainder(space.width, width + side)
  if (remainingLength > 0)
    layout.offcuts.push({
      x: x + length + end,
      y,
      length: remainingLength,
      width: space.width,
    })
  if (remainingWidth > 0)
    layout.offcuts.push({ x, y: y + width + side, length, width: remainingWidth })
}

/** Split oversize blanks for pricing only, then reuse rectangular offcuts
 * without rotating the flooring tongue across the length of the bench. */
function packSheets(blanks: Blank[], product: Product, kerf: number) {
  const pieces: Blank[] = []
  for (const blank of blanks) {
    for (let x = 0; x < blank.length; x += sheet.length) {
      for (let y = 0; y < blank.width; y += sheet.width) {
        pieces.push({
          name: blank.name,
          length: Math.min(sheet.length, blank.length - x),
          width: Math.min(sheet.width, blank.width - y),
        })
      }
    }
  }
  const groups: Layout[] = []
  for (const piece of pieces.sort((a, b) => b.length * b.width - a.length * a.width)) {
    const fits = (r: Rect) =>
      remainder(r.length, piece.length) >= 0 && remainder(r.width, piece.width) >= 0
    let layout = groups.find((item) => item.offcuts.some(fits))
    if (!layout) {
      layout = createLayout(product, sheet.width)
      groups.push(layout)
    }
    place(layout, layout.offcuts.findIndex(fits), piece, kerf)
  }
  return { groups, joins: pieces.length > blanks.length }
}

function materialLoss(layouts: Layout[], timber: boolean) {
  const measure = (r: Rect) => (timber ? r.length : r.length * r.width)
  const sum = (pieces: Rect[]) => pieces.reduce((total, r) => total + measure(r), 0)
  const purchased = sum(layouts.map((l) => l.stock))
  const saw = sum(layouts.flatMap((l) => l.saw))
  const offcuts = sum(layouts.flatMap((l) => l.offcuts))
  return { purchased, saw, offcuts, percent: purchased ? (100 * (saw + offcuts)) / purchased : 0 }
}

/** Price the workbench's complete blanks using fixed stock and per-item overrides in cents. */
export function estimate(
  cuts: Cut[],
  section: Section,
  prices: Prices = {},
  options = defaultStock,
) {
  const products = catalogue(section, prices)
  const blanks = cuts.flatMap((c) => Array.from({ length: c.quantity }, () => c))
  const pine = blanks.filter((c) => c.material === "pine").sort((a, b) => b.length - a.length)
  const boards = blanks.filter((c) => c.material === "board")
  const available = products.pine.filter((p) => options.lengths.includes(p.length))
  const longest = pine[0]
  const error =
    available.length === 0
      ? "Select at least one timber length."
      : longest && !available.some((p) => remainder(p.length, longest.length) >= 0)
        ? `The ${longest.name.toLowerCase()} needs ${Math.ceil(longest.length)} mm. Select a longer stock length or shorten the design.`
        : null
  const sheets = packSheets(boards, products.board, options.kerf)
  const timberPlan = error || !longest ? [] : packTimber(pine, available, options.kerf)
  const plan = [...timberPlan, ...sheets.groups]
  const rows = (boards.length ? [...products.pine, products.board] : products.pine).map(
    (product) => ({
      ...product,
      quantity: plan.filter((item) => item.product.id === product.id).length,
    }),
  )
  const timberLoss = materialLoss(timberPlan, true)
  const sheetLoss = materialLoss(sheets.groups, false)
  // Weight the two loss rates by purchased volume to combine unlike units.
  const timberVolume = timberLoss.purchased * (longest?.width ?? 0) * (longest?.thickness ?? 0)
  const sheetVolume = sheetLoss.purchased * (boards[0]?.thickness ?? 0)
  const volume = timberVolume + sheetVolume
  return {
    rows,
    plan,
    timberPlan,
    sheetPlan: sheets.groups,
    joins: sheets.joins,
    error,
    loss: {
      timber: timberLoss,
      sheets: sheetLoss,
      overall:
        error || !volume
          ? null
          : (timberVolume * timberLoss.percent + sheetVolume * sheetLoss.percent) / volume,
    },
    total: error ? null : rows.reduce((sum, row) => sum + row.quantity * row.cents, 0) / 100,
    pine: pine.reduce((sum, c) => sum + c.length, 0) / 1000,
    board: boards.reduce((sum, c) => sum + c.length * c.width, 0) / 1e6,
  }
}
