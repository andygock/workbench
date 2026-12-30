import { ChevronDown, Download, Link2 } from "lucide-react"
import { useEffect, useState } from "react"
import { type Configuration, canonicalBase, shareUrl } from "../app/config.ts"
import type { estimate } from "../cutting/stock.ts"
import { workbench } from "../design/workbench.ts"
import { csv } from "../exports/csv.ts"
import { solidcraft } from "../exports/solidcraft.ts"
import shared from "../styles/shared.module.css"
import s from "./Header.module.css"

type Status = { kind: "idle" } | { kind: "creating" } | { kind: "notice"; message: string }

/** Export the current configuration and keep PDF progress visible during clipboard writes. */
export function Header({
  config,
  cost,
  cutRows,
  joinWarning,
}: {
  config: Configuration
  cost: ReturnType<typeof estimate>
  cutRows: (string | number)[][]
  joinWarning: string
}) {
  const link = shareUrl(canonicalBase, config)
  const purchases = cost.rows.filter((row) => row.quantity > 0)

  const [status, setStatus] = useState<Status>({ kind: "idle" })
  const [menuOpen, setMenuOpen] = useState(false)
  const [modelUrl, setModelUrl] = useState<string>()
  const { p, payload } = config
  useEffect(() => {
    if (!menuOpen) return
    // Prepare the link before activation so the browser handles the download directly.
    try {
      const data = solidcraft(p, payload)
      const url = URL.createObjectURL(new Blob([data], { type: "application/octet-stream" }))
      setModelUrl(url)
      return () => {
        // Closing the menu can precede the browser starting the download.
        setTimeout(() => URL.revokeObjectURL(url), 60000)
      }
    } catch (error) {
      console.error(error)
      setModelUrl(undefined)
      setStatus({ kind: "notice", message: "SolidCraft export failed. Please try again." })
    }
  }, [menuOpen, p, payload])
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
  async function exportReport() {
    if (creating) return
    setStatus({ kind: "creating" })
    try {
      const { report } = await import("../exports/report.ts")
      report(config, link).save(`${workbench.id}.pdf`)
      setStatus({ kind: "idle" })
    } catch (error) {
      console.error(error)
      setStatus({ kind: "notice", message: "PDF export failed. Please try again." })
    }
  }
  return (
    <header className={s.header}>
      <img src="/mark.svg" alt="" />
      workbench
      <b />
      <h1>{workbench.name}</h1>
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
          if (!event.currentTarget.open) setModelUrl(undefined)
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
            <a href={modelUrl} download={`${workbench.id}.sc`}>
              SolidCraft · SC
            </a>
          ) : (
            <button type="button" disabled>
              SolidCraft · SC
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              csv(
                [
                  [
                    "Part",
                    "Material",
                    "Qty",
                    "Length (mm)",
                    "Width (mm)",
                    "Thickness (mm)",
                    "Machining",
                  ],
                  ...cutRows,
                ],
                "workbench-cuts",
              )
            }
          >
            Cutting list · CSV
          </button>
          <button
            type="button"
            disabled={!!cost.error}
            onClick={() =>
              csv(
                [
                  ["Bunnings item", "Material", "Quantity", "AUD each", "Amount (AUD)", "Product"],
                  ...purchases.map((row) => [
                    row.id,
                    row.name,
                    row.quantity,
                    (row.cents / 100).toFixed(2),
                    ((row.quantity * row.cents) / 100).toFixed(2),
                    row.url,
                  ]),
                  ["", "Total", "", "", cost.total?.toFixed(2) ?? ""],
                  ...(cost.joins ? [[joinWarning]] : []),
                ],
                "workbench-cost",
              )
            }
          >
            Cost estimate · CSV
          </button>
        </div>
      </details>
    </header>
  )
}
