import type { Model } from "../design/workbench.ts"
import shared from "../styles/shared.module.css"
/** Display the same blank dimensions as the CSV export. */
export function CuttingList({
  model,
  cutRows,
  openFront,
}: {
  model: Model
  openFront: boolean
  cutRows: (string | number)[][]
}) {
  return (
    <>
      {" "}
      <p>Blank sizes in millimetres. See Cutting plan for stock layouts and offcuts.</p>
      <div className={shared.scroll}>
        <table>
          <thead>
            <tr>
              {["Part", "Material", "Qty", "Length", "Width", "Thickness", "Machining"].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cutRows.map((row) => (
              <tr key={row[0]}>
                {row.map((cell, i) => (
                  <td key={["part", "stock", "qty", "length", "width", "thickness", "notes"][i]}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        {openFront ? "Rear leg" : "Leg"} centres {model.pitch.toFixed(1)} mm apart. Maximum joist
        spacing on top {model.topPitch.toFixed(1)} mm
        {model.shelfPitch && `, shelf ${model.shelfPitch.toFixed(1)} mm`}. The last joist sits
        inside the end leg.
      </p>
    </>
  )
}
