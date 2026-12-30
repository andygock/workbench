import { defaultStock, lengths, type Prices, productIds } from "./stock.ts"
import { type Parameters, sections, workbench } from "./workbench.ts"

export const repositoryUrl = "https://github.com/andygock/workbench"
export const canonicalBase = "https://workbench.gock.net/"
export const pages = [
  "3D view",
  "Mark-out",
  "Cutting list",
  "Cutting plan",
  "Cost estimate",
  "Load calculator",
] as const
export type Page = (typeof pages)[number]
export const renderStyles = {
  wood: "Wood render",
  lines: "Line drawing",
  hidden: "Dotted hidden edges",
} as const
export type ViewSettings = {
  style: keyof typeof renderStyles
  exploded: boolean
  showSheets: boolean
  dims: boolean
}
export type Configuration = {
  p: Parameters
  stock: typeof defaultStock
  prices: Prices
  payload: number
  page: Page
  view: ViewSettings
}
const pageSlug = (page: Page) => page.toLowerCase().replaceAll(" ", "-")

/** Only write differences from the design defaults. Explicit empty stock selections
 * and zero-cent price overrides must survive a round trip. */
export function shareUrl(base: string, { p, stock, prices, payload, page, view }: Configuration) {
  const url = new URL(base)
  const query = new URLSearchParams({ design: workbench.id })
  for (const key of Object.keys(workbench.defaults) as (keyof Parameters)[]) {
    const value = p[key]
    if (value !== workbench.defaults[key])
      query.set(
        key,
        typeof value === "boolean" ? String(+value) : String(value).replace(" × ", "x"),
      )
  }
  const selected = lengths.filter((n) => stock.lengths.includes(n)).join(",")
  if (selected !== defaultStock.lengths.join(",")) query.set("stock", selected)
  if (stock.kerf !== defaultStock.kerf) query.set("kerf", String(stock.kerf))
  if (payload !== 200) query.set("payload", String(payload))
  for (const [id, cents] of Object.entries(prices))
    if (productIds.has(id)) query.set(`price-${id}`, String(cents))
  if (page !== pages[0]) query.set("tab", pageSlug(page))
  if (view.exploded) query.set("exploded", "1")
  if (!view.showSheets) query.set("sheets", "0")
  if (view.style !== "wood") query.set("style", view.style)
  if (!view.dims) query.set("dims", "0")
  url.search = query.toString()
  url.hash = ""
  return url.href
}

/** Apply the same coupled dimension limits as the controls before generating geometry. */
export function readConfiguration(url: string): Configuration {
  const q = new URL(url).searchParams
  if (q.has("design") && q.get("design") !== workbench.id) throw new Error("Unknown design")
  const d = workbench.defaults
  function numeric(key: string, fallback: number, min: number, max: number, scale = 1) {
    const raw = q.get(key)
    const n = Number(raw)
    return raw?.trim() && Number.isInteger(n * scale) && n >= min && n <= max ? n : fallback
  }
  const depth = numeric("depth", d.depth, 500, 1500)
  const height = numeric("height", d.height, 650, 1300)
  const shelf = q.get("shelf") !== "0"
  const front = numeric("front", Math.min(d.front, depth - 400), 0, Math.min(300, depth - 400))
  const section =
    (Object.keys(sections) as Parameters["section"][]).find(
      (s) => s.replace(" × ", "x") === q.get("section"),
    ) ?? d.section
  const prices: Prices = {}
  for (const id of productIds) {
    const cents = numeric(`price-${id}`, -1, 0, 1000000)
    if (cents >= 0) prices[id] = cents
  }
  const style = q.get("style")
  const requested = q.get("stock")?.split(",").map(Number)
  return {
    p: {
      section,
      depth,
      height,
      front,
      length: numeric("length", d.length, 1200, 4800),
      rear: numeric(
        "rear",
        Math.min(d.rear, depth - 400 - front),
        0,
        Math.min(300, depth - 400 - front),
      ),
      end: numeric("end", d.end, 0, 200),
      pairs: numeric("pairs", d.pairs, 0, 4),
      shelf,
      braces: q.get("braces") === "1",
      openFront: q.get("openFront") === "1",
      ownSheets: q.get("ownSheets") === "1",
      shelfTop: numeric("shelfTop", d.shelfTop, 130, (shelf ? height : 1300) - 310),
      topSpacing: numeric("topSpacing", d.topSpacing, 150, 900),
      shelfSpacing: numeric("shelfSpacing", d.shelfSpacing, 150, 900),
    },
    prices,
    stock: {
      kerf: numeric("kerf", defaultStock.kerf, 0, 10, 10),
      lengths: requested ? lengths.filter((n) => requested.includes(n)) : defaultStock.lengths,
    },
    payload: numeric("payload", 200, 0, 10000),
    page: pages.find((page) => pageSlug(page) === q.get("tab")) ?? pages[0],
    view: {
      exploded: q.get("exploded") === "1",
      style: style === "lines" || style === "hidden" ? style : "wood",
      showSheets: q.get("sheets") !== "0",
      dims: q.get("dims") !== "0",
    },
  }
}
