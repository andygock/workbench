import { ChartPie, CodeXml, Layers, Ruler, Wallet, Weight } from "lucide-react"
import type { DisplayModel as Model } from "../app/config.ts"
import { repositoryUrl } from "../app/config.ts"
import s from "./Footer.module.css"
/** Summarise the current design across all tabs. */
export function Footer({
  model,
  loss,
  pine,
  total,
}: {
  model: Model
  loss: number | null
  pine: number
  total: string
}) {
  return (
    <footer className={s.footer}>
      {(
        [
          [Layers, "Parts", model.parts.length],
          [Ruler, "Timber length", `${pine.toFixed(2)} m`],
          [Weight, "Est. mass", `${model.mass.toFixed(1)} kg`],
          [ChartPie, "Stock loss", loss === null ? "—" : `${loss.toFixed(1)}%`],
          [Wallet, "Est. cost", total],
        ] as const
      ).map(([Icon, label, value]) => (
        <div key={label}>
          <Icon />
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
      <a
        className={s.repo}
        href={repositoryUrl}
        target="_blank"
        rel="noreferrer"
        title="View Workbench on GitHub"
      >
        <CodeXml />
        <span>GitHub</span>
      </a>
    </footer>
  )
}
