/** Stock dimensions in millimetres for STRUCTAflor General Purpose MR particleboard. */
export const panels = {
  board: { tongue: "YELLOWtongue", thickness: 19, width: 800 },
  red800: { tongue: "REDtongue", thickness: 22, width: 800 },
  blue600: { tongue: "BLUEtongue", thickness: 25, width: 600 },
}
export type Panel = keyof typeof panels
export const panelKeys = Object.keys(panels) as Panel[]
export const panelLength = 3600

/** Identify stock by tongue and dimensions. */
export function panelName(key: Panel) {
  const { tongue, thickness, width } = panels[key]
  return `${tongue} · ${panelLength} × ${width} × ${thickness} mm`
}
