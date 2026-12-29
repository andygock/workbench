# workbench

Run `pnpm install --frozen-lockfile` and `pnpm dev` with Node 22.23 or later and pnpm 12. The viewer uses WebGL 2. Drag to orbit, right-drag to pan and scroll to zoom. Use the camera menu for orthographic views. Press Escape to exit the expanded viewer.

The initial design is **Garage Workbench**. The default URL is `?design=garage-workbench`. Edits update the query string in place. Reloading or sharing restores dimensions, section, options, selected lengths, kerf, payload, price overrides, tab and visibility settings. Camera position and zoom are local. Copy link uses `https://workbench.gock.net/` even in development. Anyone with the link can read the included price overrides.

Choose **Export → Full report · PDF** from any tab for the full A4 workshop report. The assembled and exploded illustrations include all fitted parts. The frame page uses vector line drawings from opposite corners. Choose Hide sheets in the assembled viewer to inspect the joinery without textures or shadows. The report includes click-through configuration, repository and supplier links. The CSV options export the cutting list and purchases separately.

## Frame mark-out

Use **Mark-out** or the dimensioned PDF views. Face the front and measure from the left frame end, excluding any worktop overhang. Mark the front and rear rails from the same physical end. Tables show left edges, centres and right edges in millimetres, rounded to 0.1 mm. Measure each position from zero to avoid accumulating rounding errors. The load calculator uses the unrounded distance between adjacent leg centres. Rail heights are measured up from the foot. Separate plan views appear when top and shelf joists differ.

## Quantities and limits

- Timber length includes full brace blanks. Mass deducts rebates, angle cuts and shelf notches. The estimate compares cutting plans for fixed Bunnings MGP10 H2 Blue Pine lengths from 2.4 to 6.0 m. It prices whole 3600 × 800 × 19 mm Yellow Tongue sheets, reuses rectangular offcuts and allows for saw kerf, including cuts that leave offcuts. Cutting plan and Cost estimate share the selected lengths (2.4, 3.0, 3.6 and 4.8 m by default) and blade kerf (3 mm by default). The packing heuristic can leave spare material. Oversize boards assume joins for costing only. Check support, trim and stock availability before ordering.
- Cutting plan groups identical patterns. Hatched areas show remaining offcuts. Loss includes those offcuts and saw kerf before rebates, notches and mitres. Timber uses length, flooring uses area and total loss uses purchased volume.
- The bundled AUD prices are a 30 December 2026 snapshot. Follow the product links in Cost estimate to check your store. Overrides are stored per item in cents in the URL. Select 90 × 35, 90 × 45 or 70 × 35 mm in Frame to change the model and the upright rail section used in the calculations.
- The upper frame analysis distributes the worktop load to the joists and solves the continuous rails at the actual leg centres using the [three-moment equation](https://bsa-iiith.vlabs.ac.in/exp/continuous-beams/docs/Exp-3%20Continuous%20Beams.pdf#page=2). It compares bending, shear, seat bearing and joist connection demands. The load analysis lists the assumed strengths and factors. Both payload estimates exclude sideways instability, leg buckling and sheet failure. Neither establishes a safe working load or predicts actual collapse.
- The separate original comparison uses two simply supported rails, 10,000 MPa elastic modulus and an arbitrary 6 MPa reference stress. This reference has no effect on the upper frame estimates.
- The brace warning checks vertical clearance at plumb cuts. Changes to dimensions and spacing require a separate joinery and interference check before fabrication.

## Adding designs

Implement `Design<P, A>` in a separate module alongside `src/workbench.ts`. Supply a unique URL identifier, register the design in the URL reader and app shell, and provide defaults, a builder and measured reference data. Convert CAD axes to millimetres with Z up. Each part has an extruded profile and an exploded offset. The viewer expects a centre point. Extend the part representation and renderer for curved or imported mesh bodies. Wire the design's controls and analysis into the React shell. The app has no live CAD connection or native SolidWorks parser.

Run `pnpm check`, `pnpm test` and `pnpm build`. The reference tests compare every default mesh with the reference model’s bounding box and volume. The build writes static assets to `dist`.
