import type { Layout, Rect } from "./stock.ts"
export const colours: Record<string, string> = {
  Post: "#a9d7f7",
  Bearer: "#f7ce88",
  Rail: "#a5decb",
  Deck: "#a9d7f7",
  Leg: "#a9d7f7",
  "Top rail": "#a5decb",
  "Shelf rail": "#c2e6a0",
  "Top joist": "#f7ce88",
  "Shelf joist": "#e8c4f5",
  "Rear brace": "#f8b5ad",
  "End brace": "#bfc5fc",
  Worktop: "#a5decb",
  Shelf: "#a9d7f7",
}
const mm = (n: number) => Number(n.toFixed(2))
export const size = (r: Rect, board: boolean) =>
  board ? `${mm(r.length)} × ${mm(r.width)}` : `${mm(r.length)}`
/** Group identical boards so each drawing can be repeated the indicated number of times. */
export function patterns(items: Layout[]) {
  const groups = new Map<string, { layout: Layout; count: number }>()
  for (const layout of items) {
    const id = JSON.stringify([layout.product.id, layout.cuts])
    const group = groups.get(id)
    if (group) group.count++
    else groups.set(id, { layout, count: 1 })
  }
  return [...groups.entries()]
}
