# workbench

Run `pnpm install --frozen-lockfile` and `pnpm dev` with Node 22.23 or later and pnpm 12. The viewer uses WebGL 2. Drag to orbit, right-drag to pan and scroll to zoom. Use the camera menu for orthographic views. Press Escape to exit the expanded viewer.

The initial design reproduces the open SolidCraft **Garage Workbench - Joinery** model. Changes are local to the page and reset on reload. Export the cutting list or material estimate as CSV before leaving.

## Quantities and limits

- Timber length includes full brace blanks. Mass deducts rebates, angle cuts and shelf notches. The price uses cut stock at editable example rates of $5/m and $25/m² plus 10% waste. Check available sheet sizes, kerf, stock lengths and currency before ordering.
- The calculator reproduces the model's two simply supported rails with a uniformly distributed load. See the [University of Michigan beam analysis notes](https://wood.tcaup.umich.edu/lectures/2021/Lec5-Notes_BeamAnalysis.pdf#page=35). The model supplies the assumed comparison stress of 6 MPa and elastic modulus of 10,000 MPa. The calculation excludes joint, floor, sheet and joist failure, racking, impact and creep. It cannot determine a safe working load.
- The brace warning checks vertical clearance at plumb cuts. Changes to dimensions and spacing require a separate joinery and interference check before fabrication.

## Adding designs

Implement `Design<P, A>` in a separate module alongside `src/workbench.ts`. Supply defaults, a builder and measured reference data. Convert CAD axes to millimetres with Z up. Each part has an extruded profile and an exploded offset. The viewer expects a centre point. Extend the part representation and renderer for curved or imported mesh bodies. Wire the design's controls and analysis into the React shell. The app has no live CAD connection or native SolidWorks parser.

Run `pnpm check`, `pnpm test` and `pnpm build`. The reference tests compare every default mesh with the SolidCraft bounding box and volume. The build writes static assets to `dist`.
