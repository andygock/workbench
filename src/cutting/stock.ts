import type { Cut } from "../design/design.ts"
import { type Panel, panelLength, panelName, panels } from "../design/panels.ts"
import type { Section } from "../design/workbench.ts"

export const lengths = [2400, 2700, 3000, 3600, 4200, 4800, 5400, 6000]
/** AUD cents per linear metre of timber or per sheet of flooring. */
export const defaultPrices = {
  "90 × 35": 480,
  "90 × 45": 581,
  "70 × 35": 439,
  board: 5140,
  red800: 7725,
  blue600: 9878,
} satisfies Record<Section | Panel, number>
export type Prices = Partial<typeof defaultPrices>
export const defaultStock = { lengths: [2400, 3000, 3600, 4800], kerf: 3 }
type Blank = { name: string; length: number; width: number }
type Product = { id: string; name: string; length: number; cents: number }

function timberProducts(section: Section, prices: Prices) {
  const rate = prices[section] ?? defaultPrices[section]
  return lengths.map((length) => ({
    length,
    id: `${section}-${length}`,
    name: `${section} mm · ${(length / 1000).toFixed(1)} m`,
    cents: Math.round((rate * length) / 1000),
  }))
}

function sheetProduct(panel: Panel, prices: Prices) {
  return {
    id: panel,
    name: `STRUCTAflor ${panelName(panel)}`,
    length: panelLength,
    width: panels[panel].width,
    cents: prices[panel] ?? defaultPrices[panel],
  }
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
function packSheets(blanks: Blank[], product: Product & { width: number }, kerf: number) {
  const pieces: Blank[] = []
  for (const blank of blanks) {
    for (let x = 0; x < blank.length; x += product.length) {
      for (let y = 0; y < blank.width; y += product.width) {
        pieces.push({
          name: blank.name,
          length: Math.min(product.length, blank.length - x),
          width: Math.min(product.width, blank.width - y),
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
      layout = createLayout(product, product.width)
      groups.push(layout)
    }
    place(layout, layout.offcuts.findIndex(fits), piece, kerf)
  }
  return groups
}

function materialLoss(layouts: Layout[], timber: boolean) {
  const measure = (r: Rect) => (timber ? r.length : r.length * r.width)
  const sum = (pieces: Rect[]) => pieces.reduce((total, r) => total + measure(r), 0)
  const purchased = sum(layouts.map((l) => l.stock))
  const saw = sum(layouts.flatMap((l) => l.saw))
  const offcuts = sum(layouts.flatMap((l) => l.offcuts))
  return { purchased, saw, offcuts, percent: purchased ? (100 * (saw + offcuts)) / purchased : 0 }
}

/** Price the workbench's complete blanks using fixed stock and metre and sheet rates in cents. */
export function estimate(
  cuts: Cut[],
  section: Section,
  prices: Prices = {},
  options = defaultStock,
) {
  const timber = timberProducts(section, prices)
  const blanks = cuts.flatMap((c) => Array.from({ length: c.quantity }, () => c))
  const pine = blanks.filter((c) => c.material === "pine").sort((a, b) => b.length - a.length)
  const boards = blanks.filter((c) => c.material === "board")
  const available = timber.filter((p) => options.lengths.includes(p.length))
  const longest = pine[0]
  const error =
    available.length === 0
      ? "Select at least one timber length."
      : longest && !available.some((p) => remainder(p.length, longest.length) >= 0)
        ? `The ${longest.name.toLowerCase()} needs ${Math.ceil(longest.length)} mm. Select a longer stock length or shorten the design.`
        : null
  const sheetProducts = [...new Set(boards.map((cut) => cut.panel ?? "board"))].map((panel) =>
    sheetProduct(panel, prices),
  )
  const oversized: string[] = []
  let sheetVolume = 0
  let sheetWaste = 0
  // Offcuts are interchangeable only within the same flooring product.
  const sheetPlan = sheetProducts.flatMap((product) => {
    const matching = boards.filter((cut) => (cut.panel ?? "board") === product.id)
    for (const cut of matching) {
      if (cut.length > product.length || cut.width > product.width) {
        oversized.push(
          `${cut.name} (${cut.length} × ${cut.width} mm) exceeds its ${product.length} × ${product.width} mm sheet.`,
        )
      }
    }
    const layouts = packSheets(matching, product, options.kerf)
    const loss = materialLoss(layouts, false)
    const thickness = panels[product.id].thickness
    sheetVolume += loss.purchased * thickness
    sheetWaste += (loss.saw + loss.offcuts) * thickness
    return layouts
  })
  const joinWarning = oversized.length
    ? `${oversized.join(" ")} The estimate allows for joins. Check joint locations and support before cutting.`
    : ""
  const timberPlan = error || !longest ? [] : packTimber(pine, available, options.kerf)
  const plan = [...timberPlan, ...sheetPlan]
  const rows = [...timber, ...sheetProducts].map((product) => ({
    ...product,
    quantity: plan.filter((item) => item.product.id === product.id).length,
  }))
  const timberLoss = materialLoss(timberPlan, true)
  const sheetLoss = materialLoss(sheetPlan, false)
  // Weight the two loss rates by purchased volume to combine unlike units.
  const timberVolume = timberLoss.purchased * (longest?.width ?? 0) * (longest?.thickness ?? 0)
  const volume = timberVolume + sheetVolume
  return {
    rows,
    plan,
    timberPlan,
    sheetPlan,
    joinWarning,
    joins: !!joinWarning,
    error,
    loss: {
      timber: timberLoss,
      sheets: sheetLoss,
      overall:
        error || !volume ? null : (timberVolume * timberLoss.percent + 100 * sheetWaste) / volume,
    },
    total: error ? null : rows.reduce((sum, row) => sum + row.quantity * row.cents, 0) / 100,
    pine: pine.reduce((sum, c) => sum + c.length, 0) / 1000,
    board: boards.reduce((sum, c) => sum + c.length * c.width, 0) / 1e6,
  }
}
