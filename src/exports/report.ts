import { jsPDF } from "jspdf"
import { buildDesign, type Configuration, currentDesign, repositoryUrl } from "../app/config.ts"
import { colours, patterns, size } from "../cutting/patterns.ts"
import { estimate, type Rect } from "../cutting/stock.ts"
import {
  assumptions,
  basis,
  distribution,
  frameEstimates,
  frameLoads,
  liftWarning,
  limits,
} from "../design/frameLoads.ts"
import { panels } from "../design/panels.ts"
import { shelvingNote } from "../design/shelving.ts"
import { analyse, referenceStress, stressNote, supplyNote } from "../design/workbench.ts"
import { frameDrawing } from "../drawings/frameDrawing.ts"
import { type DrawingView, illustration } from "../drawings/illustration.ts"
import {
  type Drawing,
  datum,
  frontView,
  joistPlans,
  positionColumns,
  positionRows,
  sideView,
  spanNote,
  topView,
} from "../drawings/markout.ts"

const ink = "#202a32",
  muted = "#50606b",
  accent = "#136157"
const money = (n: number) => `$${n.toFixed(2)}`
const pct = (n: number) => `${n.toFixed(2)}%`
const mm = (n: number) => String(+n.toFixed(2))

/** Generate a self-contained, paginated A4 report from a configuration snapshot.
 * No UI state, screen dimensions or current camera position are required. */
export function report(config: Configuration, url: string) {
  const { stock, prices, payload } = config
  const { kind, p, model } = buildDesign(config.p)
  const design = currentDesign(p)
  const result = estimate(model.cuts, p.section, prices, stock)
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true, putOnlyUsedFonts: true })
  doc.setProperties({ title: design.name, subject: "Workshop drawings and material schedule" })
  let y = 0
  function text(
    value: string,
    x: number,
    top: number,
    pt = 10,
    bold = false,
    colour = ink,
    align: "left" | "right" | "center" = "left",
  ) {
    doc
      .setFont("helvetica", bold ? "bold" : "normal")
      .setFontSize(pt)
      .setTextColor(colour)
      .text(value, x, top, { align })
  }
  function line(at: number) {
    doc.setDrawColor("#d4dce0").setLineWidth(0.25).line(16, at, 194, at)
  }
  function page(title: string) {
    if (y) doc.addPage()
    text("Workbench", 16, 14, 12, true)
    if (kind === "shelving") text(design.name, 194, 14, 10, false, muted, "right")
    line(18)
    text(title, 16, 31, 21, true)
    y = 41
  }
  function paragraph(value: string, colour = muted) {
    doc.setFont("helvetica", "normal").setFontSize(10)
    const lines: string[] = doc.splitTextToSize(value, 177)
    for (const row of lines) {
      text(row, 16, y, 10, false, colour)
      y += 4.8
    }
    y += 2
  }
  function heading(value: string) {
    text(value, 16, y, 13, true, accent)
    y += 8
  }
  function pair(label: string, value: string) {
    text(label, 16, y, 10, false, muted)
    text(value, 194, y, 10, true, ink, "right")
    line(y + 2.5)
    y += 8.5
  }
  function drawing(view: DrawingView, height: number) {
    const image = illustration(model.parts, view)
    const scale = Math.min(178 / image.width, height / image.height)
    const w = scale * image.width,
      h = scale * image.height
    doc.addImage(image.bytes, "PNG", 105 - w / 2, y + (height - h) / 2, w, h, undefined, "FAST")
    y += height + 9
  }
  page(design.name)
  if (kind === "shelving") {
    paragraph(
      `${p.shelfCount} decks   /   ${p.section} mm MGP10 H2 Blue Pine   /   ${panels[p.panel].tongue}   /   ${p.frontRails ? "Front and rear rails" : "Rear rails only"}`,
    )
    drawing("assembled", 84)
    pair("Width × depth including straps × height", `${model.size.join(" × ")} mm`)
    pair("Clear bay width", `${p.bay} mm`)
    pair("Deck pitch", `${mm(model.pitch)} mm`)
    pair("Opening height", `${mm(model.opening.height)} mm`)
    pair("Estimated mass", `${model.mass.toFixed(2)} kg`)
    pair("Parts and cut timber", `${model.parts.length} parts   /   ${result.pine.toFixed(2)} m`)
    pair("Materials (AUD)", result.total === null ? "Unavailable" : money(result.total))
    paragraph(shelvingNote)
    page("Post mark-out (mm)")
    paragraph(model.markOut)
    for (const [i, level] of model.levels.entries())
      pair(
        `Level ${i + 1}`,
        `Housing ${mm(level.bottom)} to ${mm(level.top)}    /    Deck surface ${mm(level.deck)}`,
      )
  } else {
    paragraph(
      `${p.length} × ${p.depth} × ${p.height} mm    /    ${p.section} mm MGP10 H2 Blue Pine    /    Worktop ${model.topDeck} mm${p.shelf ? `    /    Shelf ${panels[p.shelfPanel].thickness} mm` : ""}`,
    )
    drawing("assembled", 81)
    heading("Assembled dimensions and components")
    pair("Length × depth × height", `${p.length} × ${p.depth} × ${p.height} mm`)
    pair("Overhangs, front / rear / each end", `${p.front} / ${p.rear} / ${p.end} mm`)
    pair(p.openFront ? "Rear centre legs only" : "Centre leg pairs", String(p.pairs))
    pair("Lower shelf", p.shelf ? `Fitted at ${p.shelfTop} mm` : "Omitted")
    pair(p.shelf ? "Shelf opening height" : "Floor opening height", `${model.opening.height} mm`)
    pair(
      model.opening.bays > 1 ? "Clear width per front bay" : "Clear front width",
      `${mm(model.opening.width)} mm`,
    )
    pair("Diagonal braces", p.braces ? "Fitted" : "Omitted")
    pair(
      "Maximum joist spacing, top / shelf",
      `${p.topSpacing} / ${p.shelf ? p.shelfSpacing : "n/a"} mm`,
    )
    pair("Parts and cut timber", `${model.parts.length} parts   /   ${result.pine.toFixed(2)} m`)
    pair("Estimated mass", `${model.mass.toFixed(2)} kg`)
    pair("Materials (AUD)", result.total === null ? "Unavailable" : money(result.total))
    y += 3
    if (model.braceClash) paragraph(model.braceWarning, "#a13220")
    if (result.error) paragraph(result.error, "#a13220")

    page("Assembled frame")
    paragraph(
      "Sheet material hidden. The frame and all fitted supports remain in their assembled positions.",
    )
    heading("Front right · Joist layout")
    dimensioned(frameDrawing(model.parts, false, 99))
    y += 9
    heading("Rear left · Rail and leg joints")
    dimensioned(frameDrawing(model.parts, true, 91))

    function dimensioned(view: Drawing) {
      for (const e of view.elements) {
        if (e.kind === "line") {
          doc
            .setDrawColor(e.colour)
            .setLineWidth(0.2)
            .line(16 + e.from[0], y + e.from[1], 16 + e.to[0], y + e.to[1])
        } else if (e.kind === "shape") {
          const [first, ...rest] = e.points
          doc.setDrawColor(ink).setFillColor("#ffffff").setLineWidth(0.23)
          doc.lines(
            rest.map(([x, z], i) => [x - e.points[i][0], z - e.points[i][1]]),
            16 + first[0],
            y + first[1],
            [1, 1],
            "FD",
            true,
          )
        } else {
          doc.setFont("helvetica", "bold").setFontSize(8).setTextColor(e.colour)
          const shift =
            doc.getTextWidth(e.value) * (e.align === "left" ? 0 : e.align === "center" ? 0.5 : 1)
          const [x, z] = e.at
          if (e.vertical) doc.text(e.value, 16 + x, y + z + shift, { angle: 90 })
          else doc.text(e.value, 16 + x - shift, y + z)
        }
      }
      y += view.height
    }
    function marks(positions: number[], maxRows = 12) {
      const rows = positionRows(positions, model.layout.t)
      const cols = Math.ceil(rows.length / maxRows)
      const count = Math.ceil(rows.length / cols)
      const width = 182 / cols - 4
      for (let i = 0; i < cols; i++) {
        const x = 16 + i * (width + 4)
        const group = [positionColumns, ...rows.slice(i * count, (i + 1) * count)]
        for (const [j, row] of group.entries()) {
          const top = y + j * 6
          if (j % 2 === 0) doc.setFillColor(j ? "#f5f7f8" : "#e4eeec").rect(x, top, width, 6, "F")
          for (const [k, cell] of row.entries()) {
            text(
              cell,
              x + width * [0.1, 0.38, 0.65, 0.97][k],
              top + 4.1,
              cols === 3 ? 7.6 : 9,
              !j || k === 1,
              k === 1 ? accent : ink,
              "right",
            )
          }
        }
      }
      y += (count + 1) * 6 + 4
    }
    page("Frame mark-out · Elevations")
    paragraph(datum)
    heading(model.frontSpan !== model.pitch ? "Rear legs viewed from front" : "Front · Leg pairs")
    dimensioned(frontView(model))
    paragraph(spanNote(model))
    marks(model.layout.stations, 4)
    y += 3
    heading("Right side · Rail heights from the foot")
    dimensioned(sideView(model))

    for (const plan of joistPlans(model)) {
      page(`Frame mark-out · ${plan.title.toLowerCase()} joists`)
      paragraph(datum)
      heading(`Plan view · ${plan.positions.length} joists per level`)
      dimensioned(topView(model, plan.positions))
      paragraph(
        `Mark each left edge, then measure ${model.layout.t} mm to the right. The last joist sits against the inside of the right leg. Short blocks show the legs.`,
      )
      marks(plan.positions)
    }
  }
  page("Exploded assembly")
  paragraph(`${model.parts.length} parts. Spacing is illustrative. Use the cutting list for sizes.`)
  drawing("exploded", 218)

  page("Cutting list")
  const supplied = kind === "shelving" ? shelvingNote : supplyNote(p)
  if (supplied) paragraph(supplied)
  paragraph(
    "Blank sizes in millimetres. The timber section is shown upright. Allow for machining after cutting the blanks.",
  )
  const columns = [16, 51, 65, 109]
  for (const [i, label] of ["Part", "Qty", "L × W × T", "Machining"].entries())
    text(label, columns[i], y, 9, true, muted)
  y += 6
  for (const c of model.cuts) {
    line(y - 4)
    text(c.name, 16, y, 9, true)
    text(String(c.quantity), 51, y, 9)
    text(`${mm(c.length)} × ${c.width} × ${c.thickness}`, 65, y, 9)
    const lines: string[] = doc.splitTextToSize(c.detail, 84)
    for (const row of lines) {
      text(row, 109, y, 9)
      y += 4
    }
    y += 5
  }
  if (kind === "workbench")
    paragraph(
      `${p.openFront ? "Rear leg" : "Leg"} centres ${mm(model.pitch)} mm apart. Maximum joist spacing on top ${mm(model.topPitch)} mm${model.shelfPitch ? `, shelf ${mm(model.shelfPitch)} mm` : ""}. The final joist is inset inside the end leg.`,
    )
  if (result.joins) paragraph(result.joinWarning, "#a13220")
  y += 4
  if (kind === "workbench") {
    const rail = analyse(model, payload)
    heading("Upper rails only · Original comparison")
    pair("Evenly distributed payload", `${payload} kg`)
    pair("Upper frame mass", `${model.upperMass.toFixed(2)} kg`)
    pair("Rail section and longest span", `${p.section} mm   /   ${mm(model.frontSpan)} mm`)
    pair("Midspan deflection", `${rail.sag.toFixed(3)} mm`)
    pair("Bending stress", `${rail.bending.toFixed(2)} MPa`)
    pair(
      `Comparison payload at ${referenceStress} MPa`,
      rail.comparison > 0 ? `${rail.comparison.toFixed(1)} kg` : "Reached by self-weight",
    )
    paragraph(stressNote)
    if (rail.bending > referenceStress)
      paragraph("The applied load exceeds the assumed bending stress.", "#a13220")
    paragraph(
      "Two simply supported rails equally share the payload and upper frame weight. Elastic modulus 10,000 MPa. Pine density 480 kg/m³ and flooring density 680 kg/m³.",
    )
    paragraph(
      "This comparison cannot establish a safe working load. It excludes joints, sheet strength, joists, bearing, stability, impact and creep.",
      "#92341e",
    )

    const loads = frameLoads(model, payload)
    const estimates = frameEstimates(model)
    page("Upper frame payload estimates")
    paragraph(
      "Freestanding bench with uniform worktop loading. Both estimates are additional payloads. The upper frame and worktop weight are included in the calculations.",
    )
    paragraph(limits, "#92341e")
    heading("Estimated limits and governing components")
    for (const [label, value] of Object.entries(estimates.values)) pair(label, value)
    if (estimates.working && payload > estimates.working.kg)
      paragraph("The entered load exceeds the provisional working estimate.", "#92341e")
    y += 4
    heading("Payload by failure mode")
    text("Failure mode", 16, y, 9, true, muted)
    text("Characteristic limit", 108, y, 9, true, muted, "right")
    text("Failure payload", 150, y, 9, true, muted, "right")
    text("Working payload", 194, y, 9, true, muted, "right")
    y += 7
    for (const row of estimates.rows) {
      text(row.name, 16, y, 9)
      text(row.limit, 108, y, 9, false, ink, "right")
      text(row.failure, 150, y, 9, row.governsFailure, row.governsFailure ? accent : ink, "right")
      text(row.working, 194, y, 9, row.governsWorking, row.governsWorking ? accent : ink, "right")
      line(y + 2)
      y += 7
    }
    paragraph(estimates.note)
    y += 2
    heading("Model assumptions")
    paragraph(assumptions)
    for (const note of basis) paragraph(note)
    page("Upper frame load analysis")
    paragraph(
      `Uniform payload ${payload} kg   /   Upper frame ${model.upperMass.toFixed(2)} kg   /   ${model.section} mm MGP10`,
    )
    paragraph(limits, "#92341e")
    if (loads.uplift) paragraph(liftWarning, "#92341e")
    y += 2
    heading("Peak demands at the entered load · unfactored")
    for (const [label, value] of Object.entries(loads.values)) pair(label, value)
    y += 3
    heading("Vertical reactions at the upper rail seats")
    for (const [i, label] of ["Leg centre (mm)", "Front (N)", "Rear (N)"].entries())
      text(label, 60 + i * 65, y, 9, true, muted, "right")
    y += 6
    for (const r of loads.reactions) {
      for (const [i, value] of [r.centre, r.front, r.rear].entries())
        text(value, 60 + i * 65, y, 9, false, ink, "right")
      y += 6
    }
    y += 5
    heading("Assumptions")
    paragraph(assumptions)
    paragraph(distribution)
    paragraph(
      "Elastic modulus 10,000 MPa. No shelf load. The 6 MPa comparison on the cutting list does not enter these calculations.",
    )
  }
  for (const board of [false, true]) {
    if (board && !result.sheetPlan.length) continue
    const layouts = board ? result.sheetPlan : result.timberPlan
    const loss = board ? result.loss.sheets : result.loss.timber
    const quantity = (v: number) => (board ? `${+(v / 1e6).toFixed(4)} m²` : `${mm(v)} mm`)
    function planHeader() {
      page(board ? "Sheet cutting plan" : "Timber cutting plan")
      paragraph(
        `Dimensions in mm. Black lines show ${stock.kerf} mm kerf. Grey areas are offcuts. Repeat patterns as indicated.`,
      )
      if (board)
        paragraph(
          "Crosscut first, then rip to width. Check support before joining oversize panels.",
        )
    }
    planHeader()
    if (!layouts.length) {
      paragraph(result.error ?? "No cuts required.")
      continue
    }
    paragraph(
      `${layouts.length} ${board ? "sheets" : "lengths"}   /   ${pct(loss.percent)} loss   /   Kerf ${quantity(loss.saw)}   /   Offcuts ${quantity(loss.offcuts)}`,
    )
    for (const [, { layout, count }] of patterns(layouts)) {
      const { stock: piece, cuts, saw, offcuts } = layout
      const height = board ? 39.55 : 12
      const labels = cuts.map((c, i) => `${i + 1}. ${c.name} ${size(c, board)}`).join("    ")
      const rest = offcuts.length
        ? `Offcuts   ${offcuts.map((c) => size(c, board)).join(", ")}`
        : "No offcut"
      doc.setFont("helvetica", "normal").setFontSize(10)
      const lines: string[] = doc.splitTextToSize(labels, 176)
      const remaining: string[] = doc.splitTextToSize(rest, 176)
      if (y + height + 18 + 5 * (lines.length + remaining.length) > 277) planHeader()
      text(
        `${count} × ${board ? layout.product.name : `${size(piece, false)} mm`}`,
        16,
        y,
        11,
        true,
      )
      const used = cuts.reduce((sum, c) => sum + c.length * c.width, 0)
      text(
        `${pct(100 * (1 - used / (piece.length * piece.width)))} loss`,
        194,
        y,
        9,
        false,
        muted,
        "right",
      )
      y += 3
      function rect(r: Rect, fill: string) {
        const x = 16 + (178 * r.x) / piece.length,
          top = y + (height * r.y) / piece.width
        const w = (178 * r.length) / piece.length,
          h = (height * r.width) / piece.width
        doc.setFillColor(fill).rect(x, top, Math.max(0.18, w), Math.max(0.18, h), "F")
        return { x, top, w, h }
      }
      rect(piece, "#e3e6ea")
      for (const [i, c] of cuts.entries()) {
        const { x, top, w, h } = rect(c, colours[c.name])
        if (w > 6 && h > 5) text(String(i + 1), x + w / 2, top + h / 2 + 1, 9, true, ink, "center")
      }
      for (const r of saw) rect(r, ink)
      y += height + 5
      for (const row of lines) {
        text(row, 16, y, 9)
        y += 4.5
      }
      for (const row of remaining) {
        text(row, 16, y, 9, false, muted)
        y += 4.5
      }
      y += 6
    }
  }
  page("Cost estimate")
  if (supplied) paragraph(supplied)
  paragraph("AUD   /   * indicates an edited price.")
  paragraph(
    `Selected lengths (m)   ${stock.lengths.map((n) => (n / 1000).toFixed(1)).join(", ") || "None"}     /     Saw kerf ${stock.kerf} mm`,
  )
  if (result.error) paragraph(result.error, "#a13220")
  for (const [x, label] of [
    [16, "Product"],
    [124, "Qty"],
    [144, "Each"],
    [171, "Amount"],
  ] as const)
    text(label, x, y, 9, true, muted)
  y += 8
  for (const row of result.rows) {
    line(y - 5)
    text(row.name, 16, y, 9, !!row.quantity, accent)
    text(String(row.quantity), 124, y, 9)
    text(
      money(row.cents / 100) + ((row.id in panels ? row.id : p.section) in prices ? " *" : ""),
      144,
      y,
      9,
    )
    text(money((row.quantity * row.cents) / 100), 171, y, 9, true)
    y += 9
  }
  pair("Estimated materials", result.total === null ? "Unavailable" : money(result.total))
  paragraph("Timber and sheets only. Excludes end trimming, finishes, labour and delivery.")
  y += 5
  heading("Material loss")
  if (result.loss.overall !== null) {
    pair("Timber by length", pct(result.loss.timber.percent))
    if (result.sheetPlan.length) pair("Sheets by area", pct(result.loss.sheets.percent))
    if (result.sheetPlan.length) pair("Combined by volume", pct(result.loss.overall))
    paragraph("Loss includes kerf and offcuts. Notches, rebates and angled ends are excluded.")
  } else paragraph("Select suitable timber lengths to calculate total loss.")
  for (let i = 1; i <= doc.getNumberOfPages(); i++) {
    doc.setPage(i)
    line(280)
    text("Open this configuration", 16, 287, 9, true, accent)
    doc.link(16, 282, 50, 7, { url })
    text("GitHub", 105, 287, 9, false, muted, "center")
    doc.link(98, 282, 14, 7, { url: repositoryUrl })
    text(`${i} / ${doc.getNumberOfPages()}`, 194, 287, 9, false, muted, "right")
  }
  return doc
}
