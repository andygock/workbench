import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
export default defineConfig({
  plugins: [react()],
  // Keep jsPDF's optional HTML converters out of the worker's initial download.
  worker: { format: "es" },
})
