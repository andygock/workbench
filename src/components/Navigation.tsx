import { Box, Hammer, Ruler, Scale, Scissors, TableProperties, Wallet } from "lucide-react"
import { type Configuration, designPages, type Page } from "../app/config.ts"
import shared from "../styles/shared.module.css"
import s from "./Navigation.module.css"

const icons = {
  "3D view": Box,
  "Mark-out": Ruler,
  "Cutting list": TableProperties,
  "Cutting plan": Scissors,
  "Cost estimate": Wallet,
  "Load calculator": Scale,
  Fasteners: Hammer,
}
/** Select a single workbench page. */
export function Navigation({
  page,
  show,
  p,
}: {
  p: Configuration["p"]
  page: Page
  show: (page: Page) => void
}) {
  return (
    <nav className={`${shared.bar} ${s.navigation}`}>
      {designPages(p).map((item) => {
        const Icon = icons[item]
        return (
          <button
            type="button"
            key={item}
            aria-current={page === item ? "page" : undefined}
            onClick={() => show(item)}
          >
            <Icon />
            {item}
          </button>
        )
      })}
    </nav>
  )
}
