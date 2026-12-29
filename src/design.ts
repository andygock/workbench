/** SolidCraft coordinates in mm, with positive Z upwards. */
export type XYZ = [number, number, number]
export type Material = "pine" | "board"
export type Cut = {
  name: string
  material: Material
  length: number
  width: number
  thickness: number
  quantity: number
  detail: string
}
/** A planar outline swept along a principal axis. Points use the remaining axes in order. */
export type Part = {
  profile: [number, number][]
  axis: 0 | 1 | 2
  start: number
  depth: number
  offset: XYZ
  material: Material
}
export interface Assembly {
  size: XYZ
  parts: Part[]
  cuts: Cut[]
  mass: number
}
/** Each design owns its inputs, feature generation and any design-specific analyses. */
export interface Design<P, A extends Assembly> {
  name: string
  defaults: P
  build: (parameters: P) => A
}
export const materials = { pine: "MGP10 pine", board: "Yellow Tongue" }
/** Estimate from blank dimensions, before notching and trimming. */
export function estimate(cuts: Cut[], rates: { pine: number; board: number; waste: number }) {
  const quantity = (material: Material) =>
    cuts
      .filter((c) => c.material === material)
      .reduce(
        (sum, c) =>
          sum + ((c.quantity * c.length) / 1000) * (material === "board" ? c.width / 1000 : 1),
        0,
      )
  const pine = quantity("pine"),
    board = quantity("board")
  const subtotal = pine * rates.pine + board * rates.board
  return { pine, board, subtotal, total: subtotal * (1 + rates.waste / 100) }
}
