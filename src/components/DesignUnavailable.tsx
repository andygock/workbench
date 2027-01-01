import { workbench } from "../design/workbench.ts"
import shared from "../styles/shared.module.css"
/** Offer a supported design without overwriting the incoming URL. */
export function DesignUnavailable() {
  return (
    <div className={shared.report}>
      <h1>Design unavailable</h1>
      <p>This version of Workbench cannot open that design.</p>
      <a href={`?design=${workbench.id}`}>Open {workbench.name}</a>
    </div>
  )
}
