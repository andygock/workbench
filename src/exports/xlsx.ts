import { strToU8, zipSync } from "fflate"
import type { Spreadsheet } from "./spreadsheet.ts"

const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
const packageNs = "http://schemas.openxmlformats.org/package/2006"
const mime = "application/vnd.openxmlformats-officedocument.spreadsheetml"

function escapeXml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

// Cell styles in order: general, bold header and two decimal places for AUD.
const styles = `<styleSheet xmlns="${main}">
  <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
  <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
  <borders count="1"><border/></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`

/** Build a single-sheet Excel workbook with inline text and numeric measurements and prices. */
export function xlsx({ title, headers, rows, priceColumns }: Spreadsheet) {
  const columns = headers.map((header, index) => {
    // The join warning can flow across empty cells without widening the material column.
    let longest = header.length
    for (const row of rows) {
      if (row.length > 1) longest = Math.max(longest, String(row[index]).length)
    }
    const width = Math.max(8, Math.ceil(longest * 1.1) + 3)
    return `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`
  })
  const data = [headers, ...rows].map((row, i) => {
    const cells = row.map((value, j) => {
      if (typeof value === "number") {
        return `<c s="${priceColumns?.includes(j) ? 2 : 0}"><v>${value}</v></c>`
      }
      return `<c s="${i === 0 ? 1 : 0}" t="inlineStr"><is><t>${escapeXml(value)}</t></is></c>`
    })
    return `<row r="${i + 1}">${cells.join("")}</row>`
  })
  return zipSync({
    "[Content_Types].xml": strToU8(`<Types xmlns="${packageNs}/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Override PartName="/xl/workbook.xml" ContentType="${mime}.sheet.main+xml"/>
      <Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}.worksheet+xml"/>
      <Override PartName="/xl/styles.xml" ContentType="${mime}.styles+xml"/>
    </Types>`),
    "_rels/.rels": strToU8(`<Relationships xmlns="${packageNs}/relationships">
      <Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/>
    </Relationships>`),
    "xl/workbook.xml": strToU8(`<workbook xmlns="${main}" xmlns:r="${rel}">
      <sheets><sheet name="${escapeXml(title)}" sheetId="1" r:id="rId1"/></sheets>
    </workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<Relationships xmlns="${packageNs}/relationships">
      <Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/>
      <Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/>
    </Relationships>`),
    "xl/styles.xml": strToU8(styles),
    "xl/worksheets/sheet1.xml": strToU8(`<worksheet xmlns="${main}">
      <cols>${columns.join("")}</cols><sheetData>${data.join("")}</sheetData>
    </worksheet>`),
  })
}
