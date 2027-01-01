import type { Panel } from "./panels.ts"

/** SolidCraft coordinates in mm, with positive Z upwards. */
export type XYZ = [number, number, number]
export type Material = "pine" | "board" | "strap"
export type Cut = {
  name: string
  material: Material
  length: number
  width: number
  panel?: Panel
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
  id: string
  name: string
  defaults: P
  build: (parameters: P) => A
}
export const materials = {
  strap: "Bracing strap",
  pine: "MGP10 H2 Blue Pine",
  board: "Particleboard flooring",
}

/** Rectangular profile in the two axes perpendicular to the extrusion. */
export function rectangle(x: number, y: number, a: number, b: number): Part["profile"] {
  return [
    [x, y],
    [x + a, y],
    [x + a, y + b],
    [x, y + b],
  ]
}
