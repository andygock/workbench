import { lazy, Suspense, useState } from "react"
import type { DisplayModel as Model } from "../app/config.ts"
import s from "./CuttingList.module.css"

const Preview = lazy(() => import("./PartPreview.tsx"))

/** Display the same blank dimensions as the CSV export. */

export function CuttingList({
  model,

  cutRows,

  openFront,
}: {
  model: Model

  openFront: boolean

  cutRows: (string | number)[][]
}) {
  const [hover, setHover] = useState<string>()

  const [focus, setFocus] = useState<string>()

  const [pinned, pin] = useState<string>()

  const active = model.cuts.find((c) => c.name === (hover ?? focus ?? pinned))

  return (
    <>
      <p>Blank sizes in millimetres. See Cutting plan for stock layouts and offcuts.</p>
      <div className={s.layout}>
        <div className={s.preview}>
          <Suspense fallback={null}>
            <Preview
              model={model}
              label="Cutting list preview"
              selection={model.members.flatMap(({ cut }, i) => (cut === active ? [i] : []))}
            />
          </Suspense>
          <span>{active ? `${active.name} × ${active.quantity}` : "Hover or tap a part"}</span>
        </div>
        <div className={s.list}>
          <table>
            <thead>
              <tr>
                {["Part", "Material", "Qty", "Length", "Width", "Thickness", "Machining"].map(
                  (h) => (
                    <th key={h}>{h}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {cutRows.map((row, index) => {
                const { name } = model.cuts[index]

                return (
                  <tr
                    key={name}
                    data-active={active?.name === name}
                    onPointerEnter={(e) => {
                      if (e.pointerType !== "touch") setHover(name)
                    }}
                    onPointerLeave={() => setHover(undefined)}
                    onClick={() => {
                      pin(pinned === name ? undefined : name)
                      setFocus(undefined)
                    }}
                  >
                    {row.map((cell, i) => (
                      <td
                        key={["part", "stock", "qty", "length", "width", "thickness", "notes"][i]}
                      >
                        {i === 0 ? (
                          <button
                            type="button"
                            aria-pressed={pinned === name}
                            onFocus={() => {
                              setHover(undefined)
                              setFocus(name)
                            }}
                            onBlur={() => setFocus(undefined)}
                          >
                            {index + 1} · {cell}
                          </button>
                        ) : (
                          cell
                        )}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
      {"levels" in model ? (
        <p>Deck pitch {+model.pitch.toFixed(2)} mm. See Mark-out for housing positions.</p>
      ) : (
        <p>
          {openFront ? "Rear leg" : "Leg"} centres {model.pitch.toFixed(1)} mm apart. Maximum joist
          spacing on top {model.topPitch.toFixed(1)} mm
          {model.shelfPitch && `, shelf ${model.shelfPitch.toFixed(1)} mm`}. The last joist sits
          inside the end leg.
        </p>
      )}
    </>
  )
}
