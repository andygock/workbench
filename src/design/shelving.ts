import { type Cut, type Design, type Part, rectangle, type XYZ } from "./design.ts"
import { type Panel, panels } from "./panels.ts"
import { type Section, sections } from "./workbench.ts"

const defaults = {
  bay: 1170,
  depth: 380,
  height: 2000,
  shelfCount: 6,
  frontRails: false,
  section: "70 × 35" as Section,
  panel: "board" as Panel,
  seat: 10,
  gap: 2,
  toe: 26,
}
export type ShelvingParameters = typeof defaults
// The timeline names up to eight decks. At these limits even the tallest section
// and thickest board fit below the next housing at the minimum height.
export const shelfLimits = {
  bay: [300, 3600],
  depth: [200, 800],
  height: [1100, 3000],
  shelfCount: [2, 8],
  seat: [1, 20],
  gap: [0, 10],
  toe: [1, 150],
} as const
export const shelvingNote =
  "Mass and cost exclude straps and fixings. Load capacity and stability have not been assessed."

/** Reproduce the SolidCraft housing pattern and rotate the two straps about their first post centres. */
function build(p: ShelvingParameters) {
  const { bay, depth, height, shelfCount, frontRails, seat, gap, toe, section, panel } = p
  const { w, t } = sections[section]
  const board = panels[panel].thickness
  const width = bay + 2 * t
  const pitch = (height - toe - w - board) / (shelfCount - 1)
  const levels = Array.from({ length: shelfCount }, (_, i) => {
    const bottom = toe + i * pitch
    return { bottom, top: bottom + w, deck: bottom + w + board }
  })
  const parts: Part[] = []
  const members: { cut: Cut; label: string }[] = []
  const cuts: Cut[] = []
  function timber(name: string, length: number, detail = "Square ends"): Cut {
    return { name, length, width: w, thickness: t, material: "pine", quantity: 0, detail }
  }
  function add(
    cut: Cut,
    label: string,
    profile: Part["profile"],
    axis: Part["axis"],
    start: number,
    depth: number,
    offset: XYZ,
  ) {
    if (cut.quantity === 0) cuts.push(cut)
    cut.quantity++
    members.push({ cut, label })
    parts.push({ material: cut.material, profile, axis, start, depth, offset })
  }
  const post = timber(
    "Post",
    height,
    `${shelfCount} housings, ${w} mm high × ${seat} mm deep on inside face`,
  )
  const bearer = timber("Bearer", depth - t * (1 + Number(frontRails)))
  const rail = timber("Rail", bay + 2 * seat, frontRails ? "Front and rear" : "Rear only")
  const deck: Cut = {
    name: "Deck",
    length: bay - 2 * gap,
    width: depth,
    thickness: board,
    quantity: 0,
    material: "board",
    panel,
    detail: `${gap} mm clearance each end`,
  }
  for (const right of [false, true]) {
    const side = right ? "Right" : "Left"
    const direction = right ? 1 : -1
    const outer = right ? width : 0
    const inner = outer - direction * t
    const edge = inner + direction * seat
    const profile: Part["profile"] = [
      [outer, 0],
      [inner, 0],
    ]
    for (const { bottom, top } of levels)
      profile.push([inner, bottom], [edge, bottom], [edge, top], [inner, top])
    profile.push([inner, height], [outer, height])
    for (const rear of [false, true])
      add(post, `${side} ${rear ? "rear" : "front"} post`, profile, 1, rear ? depth - w : 0, w, [
        direction * 300,
        rear ? 80 : -80,
        0,
      ])
    for (const [i, { bottom }] of levels.entries()) {
      add(
        bearer,
        `${side} bearer ${i + 1}`,
        rectangle(frontRails ? t : 0, bottom, bearer.length, w),
        0,
        right ? edge - t : edge,
        t,
        [direction * 135, 0, 0],
      )
    }
  }
  for (const [i, { bottom, top }] of levels.entries()) {
    const profile = rectangle(t - seat, bottom, rail.length, w)
    add(rail, `Rear rail ${i + 1}`, profile, 1, depth - t, t, [0, 175, 0])
    if (frontRails) add(rail, `Front rail ${i + 1}`, profile, 1, 0, t, [0, -175, 0])
    add(deck, `Deck ${i + 1}`, rectangle(t + gap, 0, deck.length, depth), 2, top, board, [0, 0, 95])
  }
  const run = bay + t,
    lift = height - 330,
    span = Math.hypot(run, lift)
  const strap: Cut = {
    name: "Rear strap",
    length: span + 24,
    width: 25,
    thickness: 1,
    material: "strap",
    quantity: 0,
    detail: "Crossed behind rear posts, excluded from stock estimate",
  }
  for (const falling of [false, true]) {
    const cos = run / span,
      sin = (falling ? -lift : lift) / span
    const origin = falling ? height - 165 : 165
    const profile = rectangle(-12, -12.5, strap.length, 25).map(([x, z]): [number, number] => [
      t / 2 + x * cos - z * sin,
      origin + x * sin + z * cos,
    ])
    add(strap, falling ? "Falling strap" : "Rising strap", profile, 1, depth + Number(falling), 1, [
      0,
      falling ? 495 : 365,
      0,
    ])
  }
  const pineVolume =
    (4 * height + bearer.quantity * bearer.length + rail.quantity * rail.length) * w * t -
    4 * shelfCount * seat * w * w
  const mass = (480 * pineVolume + 680 * deck.quantity * deck.length * depth * board) / 1e9
  const size: XYZ = [width, depth + 2, height]
  const centre: XYZ = [width / 2, depth / 2 + 1, height / 2]
  return {
    size,
    centre,
    levels,
    parts,
    members,
    cuts,
    section,
    pitch,
    mass,
    layout: { t, fd: depth, topZ: height - board - w },
    opening: { left: t, width: bay, height: pitch - board - w },
    markOut: `Measure from the foot of each post. Cut ${seat} mm deep across the inside face. Centre the rear strap ends on the posts, 165 mm from the top and bottom, with 12 mm of strap beyond each centre.`,
  }
}
export type ShelvingModel = ReturnType<typeof build>
export const shelving: Design<ShelvingParameters, ShelvingModel> = {
  id: "shelving",
  name: "Shelving",
  defaults,
  build,
}
