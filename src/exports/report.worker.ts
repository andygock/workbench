import type { Configuration } from "../app/config.ts"
import { report } from "./report.ts"

type Request = { config: Configuration; link: string }

// Transfer ownership so the main thread can download the PDF without copying it.
self.onmessage = ({ data }: MessageEvent<Request>) => {
  const pdf = report(data.config, data.link).output("arraybuffer")
  self.postMessage(pdf, { transfer: [pdf] })
}
