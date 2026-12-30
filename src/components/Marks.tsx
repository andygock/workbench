import { positionColumns, positionRows } from "../drawings/markout.ts"
import shared from "../styles/shared.module.css"
/** Show cumulative marks from the left frame edge. */
export function Marks({ positions, t }: { positions: number[]; t: number }) {
  return (
    <table className={shared.marks}>
      <thead>
        <tr>
          {positionColumns.map((column) => (
            <th key={column}>{column}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {positionRows(positions, t).map((row) => (
          <tr key={row[0]}>
            {row.map((cell, i) => (
              <td key={positionColumns[i]}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
