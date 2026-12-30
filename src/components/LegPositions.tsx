import type { Model } from "../design/workbench.ts"
import { datum, frontView, spanNote } from "../drawings/markout.ts"
import shared from "../styles/shared.module.css"
import { Diagram } from "./Diagram.tsx"
import { Marks } from "./Marks.tsx"
/** Display the load model's centre span beside actual leg face positions. */
export function LegPositions({ model }: { model: Model }) {
  return (
    <div className={shared.markout}>
      <h3>
        {model.frontSpan !== model.pitch ? "Rear legs viewed from front" : "Front · Leg pairs"}
      </h3>
      <p>{datum}</p>
      <Diagram title="Front elevation with leg marks and centre spans" view={frontView(model)} />
      <p>{spanNote(model)}</p>
      <Marks positions={model.layout.stations} t={model.layout.t} />
    </div>
  )
}
