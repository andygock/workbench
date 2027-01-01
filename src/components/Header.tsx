import { ChevronDown, Download, Link2 } from "lucide-react"
import { useEffect, useState } from "react"
import { type Configuration, canonicalBase, currentDesign, shareUrl } from "../app/config.ts"
import type { estimate } from "../cutting/stock.ts"
import { shelving } from "../design/shelving.ts"
import { workbench } from "../design/workbench.ts"
import { downloadReport } from "../exports/downloadReport.ts"
import type { Spreadsheet } from "../exports/spreadsheet.ts"
import shared from "../styles/shared.module.css"
import s from "./Header.module.css"

type Status = { kind: "idle" } | { kind: "creating" } | { kind: "notice"; message: string }

/** Export the current configuration and keep PDF progress visible during clipboard writes. */
export function Header({
  changeDesign,
  config,
  cost,
  cutRows,
  joinWarning,
}: {
  changeDesign: (id: string) => void
  config: Configuration
  cost: ReturnType<typeof estimate>
  cutRows: (string | number)[][]
  joinWarning: string
}) {
  const design = currentDesign(config.p)
  useEffect(() => {
    document.title = design.name
  }, [design])
  const link = shareUrl(canonicalBase, config)
  const purchases = cost.rows.filter((row) => row.quantity > 0)

  const spreadsheets: Spreadsheet[] = [
    {
      title: "Cutting list",
      name: `${design.id}-cuts`,
      headers: [
        "Part",
        "Material",
        "Qty",
        "Length (mm)",
        "Width (mm)",
        "Thickness (mm)",
        "Machining",
      ],
      rows: cutRows,
    },
    {
      title: "Cost estimate",
      name: `${design.id}-cost`,
      disabled: !!cost.error,
      headers: ["Material", "Quantity", "AUD each", "Amount (AUD)"],
      priceColumns: [2, 3],
      rows: [
        ...purchases.map((row) => [
          row.name,
          row.quantity,
          row.cents / 100,
          (row.quantity * row.cents) / 100,
        ]),
        ["Total", "", "", cost.total ?? ""],
        ...(cost.joins ? [[joinWarning]] : []),
      ],
    },
  ]

  const [status, setStatus] = useState<Status>({ kind: "idle" })
  const [menuOpen, setMenuOpen] = useState(false)
  const [archive, setArchive] = useState<{ p: Configuration["p"]; payload: number; url: string }>()
  const { p, payload } = config
  const modelUrl = archive?.p === p && archive.payload === payload ? archive.url : undefined
  useEffect(() => {
    if (!archive) return
    // Closing the menu can precede the browser starting the download.
    return () => {
      setTimeout(() => URL.revokeObjectURL(archive.url), 60000)
    }
  }, [archive])
  useEffect(() => {
    if (!menuOpen || modelUrl) return
    let cancelled = false
    // Prepare the link before activation so the browser handles the download directly.
    import("../exports/solidcraft.ts")
      .then(({ solidcraft }) => {
        if (cancelled) return
        const data = solidcraft(p, payload)
        const url = URL.createObjectURL(new Blob([data], { type: "application/octet-stream" }))
        setArchive({ p, payload, url })
      })
      .catch((error) => {
        if (cancelled) return
        console.error(error)
        setStatus((current) =>
          current.kind === "creating"
            ? current
            : { kind: "notice", message: "SolidCraft export failed. Please try again." },
        )
      })
    return () => {
      cancelled = true
    }
  }, [menuOpen, modelUrl, p, payload])
  const creating = status.kind === "creating"
  useEffect(() => {
    if (status.kind !== "notice") return
    const timeout = setTimeout(() => setStatus({ kind: "idle" }), 3500)
    return () => clearTimeout(timeout)
  }, [status])
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link)
      setStatus((current) =>
        current.kind === "creating" ? current : { kind: "notice", message: "Link copied" },
      )
    } catch {
      window.prompt("Copy this configuration link", link)
    }
  }
  async function exportSheet(sheet: Spreadsheet, format: "CSV" | "XLSX") {
    try {
      const { downloadSpreadsheet } = await import("../exports/spreadsheet.ts")
      downloadSpreadsheet(sheet, format)
    } catch (error) {
      console.error(error)
      setStatus((current) =>
        current.kind === "creating"
          ? current
          : { kind: "notice", message: "Spreadsheet export failed. Please try again." },
      )
    }
  }
  async function exportReport() {
    if (creating) return
    setStatus({ kind: "creating" })
    try {
      await downloadReport(config, link)
      setStatus({ kind: "idle" })
    } catch (error) {
      console.error(error)
      setStatus({ kind: "notice", message: "PDF export failed. Please try again." })
    }
  }
  return (
    <header className={s.header}>
      <img src="/mark.svg" alt="" />
      <h1>
        <select
          aria-label="Design"
          value={design.id}
          onChange={(e) => changeDesign(e.target.value)}
        >
          {[workbench, shelving].map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </h1>
      <button type="button" className={s.share} title="Copy link" onClick={copyLink}>
        <Link2 />
        <span>Copy link</span>
      </button>
      {status.kind !== "idle" && (
        <div role="status" className={s.notice}>
          {creating ? "Creating PDF…" : status.message}
        </div>
      )}
      <details
        className={`${shared.menu} ${s.export}`}
        onToggle={(event) => {
          setMenuOpen(event.currentTarget.open)
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false
        }}
      >
        <summary>
          <Download />
          Export
          <ChevronDown />
        </summary>
        <div onClickCapture={(e) => e.currentTarget.closest("details")?.removeAttribute("open")}>
          <button type="button" onClick={exportReport} disabled={creating}>
            Full report · PDF
          </button>
          {modelUrl ? (
            <a href={modelUrl} download={`${design.id}.sc`}>
              SolidCraft · SC
            </a>
          ) : (
            <button type="button" disabled>
              SolidCraft · SC
            </button>
          )}
          {spreadsheets.flatMap((sheet) =>
            (["CSV", "XLSX"] as const).map((format) => (
              <button
                key={sheet.name + format}
                type="button"
                disabled={sheet.disabled}
                onClick={() => exportSheet(sheet, format)}
              >
                {sheet.title} · {format}
              </button>
            )),
          )}
        </div>
      </details>
    </header>
  )
}
