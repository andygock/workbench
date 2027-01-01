import { createRoot } from "react-dom/client"
import { App } from "./app/App.tsx"
import { resolveDesign } from "./app/config.ts"
import { DesignUnavailable } from "./components/DesignUnavailable.tsx"

const requestedDesign = new URLSearchParams(location.search).get("design")
const supported = resolveDesign(requestedDesign)
const root = document.getElementById("root")
if (!root) throw new Error("Missing application root")
createRoot(root).render(supported ? <App /> : <DesignUnavailable />)
