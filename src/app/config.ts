import { defaultStock, lengths, type Prices } from "../cutting/stock.ts"
import { panelKeys } from "../design/panels.ts"
import { type ShelvingParameters, shelfLimits, shelving } from "../design/shelving.ts"
import { type Parameters, sections, workbench } from "../design/workbench.ts"

export const repositoryUrl = "https://github.com/andygock/workbench"
export const canonicalBase = "https://workbench.gock.net/"
export const pages = [
  "3D view",
  "Mark-out",
  "Cutting list",
  "Cutting plan",
  "Cost estimate",
  "Load calculator",
  "Fasteners",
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
  p: Parameters | ShelvingParameters
  stock: typeof defaultStock
  prices: Prices
  payload: number
  page: Page
  view: ViewSettings
}
/** Keep legacy links valid while publishing the shorter Workbench address. */
export function resolveDesign(id: string | null) {
  if (id === null || id === workbench.id || id === "garage-workbench") return workbench
  if (id === shelving.id) return shelving
  return undefined
}

/** Identify the timeline from its distinct dimensional inputs. */
export function currentDesign(p: Configuration["p"]) {
  return "bay" in p ? shelving : workbench
}

/** Preserve the relationship between each timeline, its inputs and its generated model. */
export function buildDesign(p: Configuration["p"]) {
  return "bay" in p
    ? { kind: "shelving" as const, p, model: shelving.build(p) }
    : { kind: "workbench" as const, p, model: workbench.build(p) }
}
export type DisplayModel = ReturnType<typeof buildDesign>["model"]

/** Only expose analyses supported by the selected frame. */
export function designPages(p: Configuration["p"]) {
  return pages.filter(
    (page) => !("bay" in p) || (page !== "Fasteners" && page !== "Load calculator"),
  )
}
const pageSlug = (page: Page) => page.toLowerCase().replaceAll(" ", "-")

/** Save all design and display settings. Prices stay local so reopened links use the current catalogue. */
export function shareUrl(base: string, { p, stock, payload, page, view }: Configuration) {
  const url = new URL(base)
  const query = new URLSearchParams({ design: currentDesign(p).id })
  const values: Record<string, string | number | boolean> = p
  for (const key of Object.keys(currentDesign(p).defaults)) {
    const value = values[key]
    query.set(key, typeof value === "boolean" ? String(+value) : String(value).replace(" × ", "x"))
  }
  const selected = lengths.filter((n) => stock.lengths.includes(n)).join(",")
  query.set("stock", selected)
  query.set("kerf", String(stock.kerf))
  if (!("bay" in p)) query.set("payload", String(payload))
  query.set("tab", pageSlug(page))
  query.set("exploded", String(+view.exploded))
  query.set("sheets", String(+view.showSheets))
  query.set("style", view.style)
  query.set("dims", String(+view.dims))
  url.search = query.toString()
  url.hash = ""
  return url.href
}

/** Apply the same coupled dimension limits as the controls before generating geometry. */
export function readConfiguration(url: string): Configuration {
  const q = new URL(url).searchParams
  const design = resolveDesign(q.get("design"))
  if (!design) throw new Error("Unknown design")
  const d = workbench.defaults
  function numeric(key: string, fallback: number, min: number, max: number, scale = 1) {
    const raw = q.get(key)
    const n = Number(raw)
    return raw?.trim() && Number.isInteger(n * scale) && n >= min && n <= max ? n : fallback
  }
  const depth = numeric("depth", d.depth, 500, 1500)
  const height = numeric("height", d.height, 650, 1300)
  function flag(key: string, fallback: boolean) {
    const value = q.get(key)
    return value === "1" || (value !== "0" && fallback)
  }
  const legacyOwnSheets = flag("ownSheets", false)
  const shelf = flag("shelf", d.shelf)
  const front = numeric("front", Math.min(d.front, depth - 400), 0, Math.min(300, depth - 400))
  const section =
    (Object.keys(sections) as Parameters["section"][]).find(
      (s) => s.replace(" × ", "x") === q.get("section"),
    ) ?? design.defaults.section
  function readPanel(key: string) {
    const value = q.get(key)
    // Preserve the 22 mm thickness in links using the discontinued width.
    return value === "red600" ? "red800" : panelKeys.find((panel) => panel === value)
  }
  const panel = readPanel("panel") ?? design.defaults.panel
  const style = q.get("style")
  const requested = q.get("stock")?.split(",").map(Number)
  function shelfNumber(key: keyof typeof shelfLimits) {
    const [min, max] = shelfLimits[key]
    return numeric(key, shelving.defaults[key], min, max)
  }
  const p: Configuration["p"] =
    design === shelving
      ? {
          section,
          panel,
          frontRails: flag("frontRails", shelving.defaults.frontRails),
          bay: shelfNumber("bay"),
          depth: shelfNumber("depth"),
          height: shelfNumber("height"),
          shelfCount: shelfNumber("shelfCount"),
          seat: shelfNumber("seat"),
          gap: shelfNumber("gap"),
          toe: shelfNumber("toe"),
        }
      : {
          panel,
          shelfPanel: readPanel("shelfPanel") ?? panel,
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
          braces: flag("braces", d.braces),
          openFront: flag("openFront", d.openFront),
          ownWorktop: flag("ownWorktop", legacyOwnSheets),
          ownShelf: flag("ownShelf", legacyOwnSheets),
          shelfTop: numeric("shelfTop", d.shelfTop, 130, (shelf ? height : 1300) - 310),
          topSpacing: numeric("topSpacing", d.topSpacing, 150, 900),
          shelfSpacing: numeric("shelfSpacing", d.shelfSpacing, 150, 900),
        }
  return {
    p,
    prices: {},
    stock: {
      kerf: numeric("kerf", defaultStock.kerf, 0, 10, 10),
      lengths: requested ? lengths.filter((n) => requested.includes(n)) : defaultStock.lengths,
    },
    payload: design === shelving ? 200 : numeric("payload", 200, 0, 10000),
    page: designPages(p).find((page) => pageSlug(page) === q.get("tab")) ?? pages[0],
    view: {
      exploded: q.get("exploded") === "1",
      style: style === "wood" || style === "hidden" ? style : "lines",
      showSheets: q.get("sheets") !== "0",
      dims: q.get("dims") !== "0",
    },
  }
}
