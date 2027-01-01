import type { Configuration } from "../app/config.ts"
import { currentDesign } from "../app/config.ts"

/** Keep each export isolated to the configuration captured when the user clicked. */
async function generate(config: Configuration, link: string) {
  const worker = new Worker(new URL("./report.worker.ts", import.meta.url), { type: "module" })
  try {
    return await new Promise<ArrayBuffer>((resolve, reject) => {
      worker.onmessage = (event: MessageEvent<ArrayBuffer>) => resolve(event.data)
      worker.onerror = (event) => {
        event.preventDefault()
        reject(new Error(event.message || "Unable to run the PDF worker"))
      }
      worker.onmessageerror = reject
      worker.postMessage({ config, link })
    })
  } finally {
    worker.terminate()
  }
}

/** Retain local PDF export when the browser blocks workers or cannot load the worker bundle. */
export async function downloadReport(config: Configuration, link: string) {
  const name = `${currentDesign(config.p).id}.pdf`
  let pdf: ArrayBuffer
  try {
    pdf = await generate(config, link)
  } catch (error) {
    console.warn("Retrying PDF generation on the main thread", error)
    const { report } = await import("./report.ts")
    report(config, link).save(name)
    return
  }
  const anchor = document.createElement("a")
  anchor.href = URL.createObjectURL(new Blob([pdf], { type: "application/pdf" }))
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(anchor.href), 60000)
}
