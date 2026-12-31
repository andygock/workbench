import { Component, type ReactNode, Suspense } from "react"
import shared from "../styles/shared.module.css"
/** Keep navigation and settings usable if a tab fails to load after deployment. */
export class TabBoundary extends Component<{ children: ReactNode; page: string }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    const { page, children } = this.props
    if (this.state.failed)
      return (
        <div className={shared.report} role="alert">
          <p className={shared.warning}>Could not open {page}. Reload to try again.</p>
          <button type="button" onClick={() => location.reload()}>
            Reload
          </button>
        </div>
      )
    return (
      <Suspense
        fallback={
          <div className={shared.report} role="status">
            Loading {page}…
          </div>
        }
      >
        {children}
      </Suspense>
    )
  }
}
