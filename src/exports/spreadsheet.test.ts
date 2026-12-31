import assert from "node:assert/strict"
import test from "node:test"
import { strFromU8, unzipSync } from "fflate"
import { csv } from "./spreadsheet.ts"
import { xlsx } from "./xlsx.ts"

const sheet = {
  title: "Cost estimate",
  name: "workbench-cost",
  headers: ["Material", "Quantity", "AUD each"],
  rows: [['Pine & "oak"', 2, 10.5], ["A long join warning that spans multiple columns"]],
  priceColumns: [2],
}

test("CSV keeps quoted fields, the UTF-8 marker and two decimal prices", () => {
  assert.equal(
    csv(sheet),
    '\ufeff"Material","Quantity","AUD each"\r\n"Pine & ""oak""","2","10.50"\r\n"A long join warning that spans multiple columns"',
  )
})

test("XLSX sizes columns from table cells and keeps numeric prices and quantities", () => {
  const files = unzipSync(xlsx(sheet))
  const xml = strFromU8(files["xl/worksheets/sheet1.xml"])
  const width = Number(xml.match(/width="(\d+)"/)?.[1])
  assert.ok(width > 12 && width < 30)
  assert.equal(xml.match(/<c s="1"/g)?.length, sheet.headers.length)
  assert.match(strFromU8(files["xl/styles.xml"]), /<b\/>/)
  assert.ok(xml.includes("Pine &amp; &quot;oak&quot;"))
  assert.ok(xml.includes('<c s="0"><v>2</v></c><c s="2"><v>10.5</v></c>'))
  assert.ok(xml.includes(String(sheet.rows[1][0])))
})
