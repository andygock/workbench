import { xlsx } from "./xlsx.ts"

/** Both downloads use the same values and zero-based price columns. */
export interface Spreadsheet {
  title: string
  name: string
  headers: string[]
  rows: (string | number)[][]
  priceColumns?: number[]
  disabled?: boolean
}

/** Quote CSV fields and include a UTF-8 byte order mark for spreadsheet compatibility. */
export function csv({ headers, rows, priceColumns }: Spreadsheet) {
  const data = [headers, ...rows]
    .map((row) =>
      row
        .map((cell, index) => {
          const value =
            typeof cell === "number" && priceColumns?.includes(index)
              ? cell.toFixed(2)
              : String(cell)
          return `"${value.replaceAll('"', '""')}"`
        })
        .join(","),
    )
    .join("\r\n")
  return `\ufeff${data}`
}

/** Download one table in the selected spreadsheet format. */
export function downloadSpreadsheet(sheet: Spreadsheet, format: "CSV" | "XLSX") {
  const file =
    format === "CSV"
      ? new Blob([csv(sheet)], { type: "text/csv;charset=utf-8" })
      : new Blob([xlsx(sheet)], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        })
  const link = document.createElement("a")
  link.href = URL.createObjectURL(file)
  link.download = `${sheet.name}.${format.toLowerCase()}`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
