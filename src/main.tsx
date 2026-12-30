import { createRoot } from "react-dom/client"
import { App } from "./app/App.tsx"
import { DesignUnavailable } from "./components/DesignUnavailable.tsx"
import { workbench } from "./design/workbench.ts"

const requestedDesign = new URLSearchParams(location.search).get("design")
const supported = requestedDesign === null || requestedDesign === workbench.id
const root = document.getElementById("root")
if (!root) throw new Error("Missing application root")
createRoot(root).render(supported ? <App /> : <DesignUnavailable />)
