/** Download quoted CSV with a UTF-8 byte order mark for spreadsheet compatibility. */
export function csv(rows: (string | number)[][], name: string) {
  const data = rows
    .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
    .join("\r\n")
  const link = document.createElement("a")
  link.href = URL.createObjectURL(new Blob([`\ufeff${data}`], { type: "text/csv;charset=utf-8" }))
  link.download = `${name}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
