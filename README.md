# Workbench

[Open Workbench](https://workbench.gock.net/) to design a timber workbench in your browser. Set the dimensions to fit your space, inspect the frame in 3D and get a cutting list, stock layouts and an estimated materials cost in AUD. The model, workshop drawings and calculations all use the same settings.

## Plan a bench

The default bench is 3000 mm long, 800 mm deep and 950 mm high. It has a 90 × 35 mm pine frame, two centre leg pairs and a lower shelf. Diagonal braces are off by default. The worktop and shelf use 19 mm sheet material.

Adjust the overall dimensions, worktop overhangs and maximum joist spacing. You can choose 90 × 35, 90 × 45 or 70 × 35 mm timber, set zero to four centre leg pairs, omit the front centre legs for desk use and add diagonal braces. The shelf remains optional in either layout. Opening height runs from the shelf surface or floor to the underside of the upper frame. Clear width is measured between the inside faces of adjacent front legs.

Select **Use own worktop** or **Use own shelf panel** to exclude either or both supplied panels from the cutting list, stock layouts and material costs. The model still includes the fitted sheets and the load calculator includes the weight of the selected worktop.

| Tab             | What you can do                                                                                                                                    |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3D view         | Switch between assembled and exploded views, hide the sheets to inspect the joints and toggle dimensions.                                          |
| Mark-out        | Read leg and joist positions from dimensioned plans, elevations and tables.                                                                        |
| Cutting list    | Check part quantities, blank sizes and machining details such as rebates, housings and angled cuts.                                                |
| Cutting plan    | Choose available stock lengths and saw kerf, then see how to cut each length and sheet. Identical patterns are grouped and hatching shows offcuts. |
| Cost estimate   | Review purchase quantities and edit timber and sheet prices.                                                                                       |
| Load calculator | Enter a uniformly distributed worktop payload in kilograms and see which part of the upper frame limits the estimate.                              |

In the 3D view, drag to orbit, right-drag to pan and scroll to zoom. Use **Camera views** for orthographic views. Press **Escape** to leave full screen.

The live footer includes stock loss by purchased volume. Hover over a cutting list row or focus its part name to highlight matching blanks in the inline 3D preview. Tap a row to pin or release the highlight. In the main 3D view, click a single part for its dimensions and machining details. **Inspect** provides a keyboard-accessible part list, individual visibility controls, labels and movable section planes. Leg numbers follow the mark-out stations and joists are numbered from the left. In exploded view, adjust separation under **Inspect**.

**Measure two points** reports the straight-line distance between two clicked surface points in the displayed assembly. A third point starts another measurement. Use assembled mode for fitted clearances. Picking is approximate and does not snap to edges. Use the dimensioned drawings for fabrication.

## Save, share and export

The URL records the design, stock lengths, kerf, payload, active tab and display options on load and updates as you edit. Select **Reset** to restore the current defaults and clear local price edits. Camera position and zoom stay local.

Choose [Shelving](https://workbench.gock.net/?design=shelving) in the header to configure two to eight decks with optional front rails. Mark-out lists housing positions from the foot of each post. The cutting list includes rear straps. Mass and cost cover timber and panels only. Load and fastener calculations apply only to Workbench.

**Copy link** always points to [workbench.gock.net](https://workbench.gock.net/), even when running locally. Links exclude prices and costs. Reopening a bookmark or shared link recalculates the estimate using the app's default prices.

Open **Export** from any tab to download the current design.

- **Full report · PDF** produces an A4 workshop report with assembled and exploded drawings, frame mark-out, cutting lists and layouts, costs and load calculations. It includes a link back to the configuration.
- **SolidCraft · SC** downloads an editable model. SolidCraft rebuilds the geometry on opening. Set `FrontCentreLegsOn` to `0` to omit the front centre legs and their shelf notches, or `1` to restore them. The file includes the test payload and the CAD template’s unit costs. Local price edits and stock selections stay in the configurator.
- **Cutting list · CSV or XLSX** lists the parts to make, their dimensions in millimetres and machining details.
- **Cost estimate · CSV or XLSX** lists the stock to buy, quantities, unit prices and totals.

## Before cutting

**Mark out from one end.** Face the front of the bench and use the left end of the frame as zero, excluding any worktop overhang. Measure both rails from that same physical end. Tables show edges and centres rounded to 0.1 mm. Measure each position from zero to avoid accumulating rounding errors. Measure rail heights from the foot. If the top and shelf joist layouts differ, use the separate plan for each.

**Check the joints.** The brace warning checks vertical clearance at the plumb cuts and overlap between diagonal braces. Check other joints and possible clashes after changing dimensions or spacing.

### Stock and costs

The cutting plan and cost estimate share the same stock settings. The defaults are 2.4, 3.0, 3.6 and 4.8 m lengths of MGP10 H2 Blue Pine and a 3 mm saw kerf (the width removed by the blade). Available lengths range from 2.4 to 6.0 m.

Choose STRUCTAflor General Purpose MR particleboard independently for the worktop and lower shelf. Offcuts can be shared when both use the same product. All sheets are 3600 mm long. YELLOWtongue is 800 × 19 mm, REDtongue is 800 × 22 mm and BLUEtongue is 600 × 25 mm. The planner prices whole lengths and sheets. It reuses rectangular offcuts where possible, but the layout may leave spare material. Oversized panels assume joins for costing only. Check joint positions and support before cutting.

Material loss includes kerf and remaining offcuts before machining rebates, notches or angled ends. The app measures timber loss by length, sheet loss by area and overall loss by purchased volume. Timber length includes full brace blanks. Estimated mass accounts for material removed during machining.

Use **Edit prices** to set AUD rates per linear metre for each timber section and per sheet for particleboard flooring. The estimate covers timber and sheets only, excluding end trimming, finishes, labour and delivery.

### Load calculator limits

**The estimates do not establish a safe working load or predict collapse.** The calculator models a level, freestanding bench with a uniform vertical load on the worktop. Enter the additional payload only. The calculation includes the weight of the worktop and upper frame.

The model treats the joists as simply supported and the upper rails as continuous across the actual, unrounded leg centres. It checks bending, shear, bearing at the leg rebates and joist end connections. Each joist end uses an assumed connection resistance and equal shear distribution. A negative support reaction means the assumed contact at a rebate is invalid.

The calculator shows the assumptions behind the provisional working and failure estimates. Splitting, joint layout, leg buckling, sheet failure, sideways instability, creep and impact are outside the model. The separate **Original rail comparison** uses simply supported spans and an arbitrary 6 MPa reference stress. It does not affect either estimate.

### Comparing load cases

The sensitivity table rebuilds one variation at a time at the current distributed payload. The upper diagram shows the imposed payload once across the whole panel. A single arrow locates the point load. Equal arrows under a horizontal line show uniform load per metre of panel length, integrated across its depth. Rail reactions also include self-weight. Rail elevations show support reactions on a shared arrow scale within each case. Upward arrows indicate compression and downward arrows indicate uplift. Matching rails share one elevation. Each inline 3D preview highlights the members with the highest demand relative to the assumed characteristic limits at the entered load. This ranking can differ from the governing mode at the provisional working payload.

Independent cases stay local and do not change the uniform payload estimates, shared link or report.

- **Point load** places the entire static payload at the midpoint of one top joist, with no lateral distribution through the panel. It excludes eccentric loads, torque and equipment anchorage.
- **Shelf** distributes the payload and net notched sheet weight over the shelf rectangle, using the actual lower joists and continuous rails in housings. It assumes the same end connections and bearing area as the upper frame.
- Both include their own frame weight. Rail and joist deflections are relative to their respective supports. The cases do not check combined leg loads, sheet capacity or overall stability. Results are comparative estimates only.

## Run locally

Use Node.js 22.23 or later, pnpm 12 and a browser with WebGL 2 for the 3D view.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite. The app uses React, TypeScript and Three.js. It generates the geometry in the browser without a CAD installation.

| Command      | Purpose                                                                                               |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| `pnpm check` | Check formatting and linting with Biome.                                                              |
| `pnpm test`  | Run the tests, including comparisons of default part dimensions and volumes against CAD measurements. |
| `pnpm build` | Type-check the app and build the static site in `dist/`.                                              |

## Licence

[MIT](LICENSE)
