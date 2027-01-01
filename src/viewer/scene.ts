import * as T from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import type { DisplayModel as Model, ViewSettings } from "../app/config.ts"
import type { XYZ } from "../design/design.ts"
import { dimensionOffset } from "./dimensionOffset.ts"
import { geometry } from "./geometry.ts"

/** Generate repeatable pine grain and pressed flakes without remote texture dependencies. */
function surface(board: boolean) {
  const canvas = document.createElement("canvas")
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("Canvas unavailable")
  let seed = 238
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  ctx.fillStyle = board ? "#d4ad79" : "#e8bc88"
  ctx.fillRect(0, 0, 1024, 512)
  for (let i = 0; i < (board ? 85000 : 3900); i++) {
    const x = random() * 1024,
      y = random() * 512
    ctx.fillStyle = random() < 0.52 ? "#713d15" : "#fff4d9"
    ctx.globalAlpha = random() * (board ? 0.29 : 0.14)
    if (board) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(random() * Math.PI)
      ctx.fillRect(0, 0, random() * 7, random() * 2.5)
      ctx.restore()
    } else {
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.bezierCurveTo(
        x + 80,
        y + Math.sin(y * 0.09) * 4,
        x + 160,
        y + random() * 4,
        x + random() * 560,
        y + 2,
      )
      ctx.lineTo(x, y + random() * 2)
      ctx.fill()
    }
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

export type Inspection = {
  selection: number[]
  hiddenNames: string[]
  labels: boolean
  axis: number
  slice: number
  measure: boolean
  pick: (indices: number[]) => void
  distance: (mm: number | null) => void
}
export type View = "Isometric" | "Front" | "Right" | "Top"
/** Render on demand. Return controls and a teardown for React's effect lifecycle. */
export function mount(canvas: HTMLCanvasElement, overlay?: SVGSVGElement) {
  const preview = !overlay
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.shadowMap.enabled = false
  renderer.shadowMap.type = T.PCFShadowMap
  let inspection: Inspection
  let plane: T.Plane | undefined
  let points: T.Vector3[] = []
  let start: T.Vector2 | undefined
  const ray = new T.Raycaster()
  function down(e: PointerEvent) {
    start = e.button === 0 ? new T.Vector2(e.clientX, e.clientY) : undefined
  }
  function up(e: PointerEvent) {
    if (!start || start.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 4) return
    start = undefined
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      camera,
    )
    const hit = ray
      .intersectObjects(group.children, false)
      .find((h) => h.object.visible && (!plane || plane.distanceToPoint(h.point) >= 0))
    if (!inspection.measure) {
      inspection.pick(hit ? [hit.object.userData.index] : [])
      return
    }
    if (!hit) return
    if (points.length === 2) points = []
    points.push(hit.point)
    inspection.distance(points.length === 2 ? points[0].distanceTo(points[1]) : null)
    draw()
  }
  canvas.addEventListener("pointerdown", down)
  canvas.addEventListener("pointerup", up)
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 40000)
  camera.up.set(0, 0, 1)
  const orbit = new OrbitControls(camera, canvas)
  orbit.enableZoom = !preview
  orbit.enablePan = !preview
  orbit.minZoom = 0.25
  orbit.maxZoom = 10
  const textures: Partial<Record<"board" | "pine", T.CanvasTexture>> = {}
  function texture(material: "board" | "pine") {
    textures[material] ??= surface(material === "board")
    return textures[material]
  }
  const faint = new T.LineBasicMaterial({
    color: 0x505860,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  })
  const edge = new T.LineBasicMaterial({ color: 0x482409, transparent: true, opacity: 0.36 })
  // White faces write depth first. Only edges behind those faces pass this test.
  const hidden = new T.LineDashedMaterial({
    color: 0x858585,
    dashSize: 1.5,
    gapSize: 3,
    depthFunc: T.GreaterDepth,
    depthWrite: false,
    transparent: true,
  })
  const group = new T.Group()
  scene.add(group)
  let opening: (Model["opening"] & { top: number; front: number; rear: number }) | null = null
  let exploded = false
  let l = 0,
    d = 0,
    h = 0
  const bounds = new T.Box3()
  function release(obj: T.Object3D) {
    if (obj instanceof T.Mesh || obj instanceof T.LineSegments) {
      obj.geometry.dispose()
      if (obj.material !== faint && obj.material !== edge && obj.material !== hidden)
        obj.material.dispose()
    }
  }
  let built: { model: Model; style: ViewSettings["style"]; showSheets: boolean } | undefined

  // Reuse the WebGL context, textures and camera as dimensions change.
  function update(
    model: Model,
    separate: number,
    showSheets: boolean,
    style: ViewSettings["style"],
  ) {
    points = []
    exploded = separate > 0
    opening = {
      ...model.opening,
      left: model.opening.left - model.centre[0],
      top: model.layout.topZ - model.centre[2],
      front: -model.centre[1],
      rear: model.layout.fd - model.centre[1],
    }
    ;[l, d, h] = model.size.map((n) => n / 2)
    const linework = style !== "wood"
    const shadows = !preview && !exploded && !linework
    renderer.shadowMap.enabled = shadows
    sun.castShadow = shadows
    floor.visible = shadows
    edge.color.set(linework ? 0x111111 : 0x482409)
    edge.opacity = linework ? 1 : 0.36
    floor.position.z = -h - 1
    if (built?.model !== model || built.style !== style || built.showSheets !== showSheets) {
      rebuild(model, style, showSheets)
      built = { model, style, showSheets }
    }
    // Always place from the CAD origin so repeated slider movements cannot accumulate drift.
    const centre = new T.Vector3(...model.centre)
    const offset = new T.Vector3()
    for (const mesh of group.children) {
      if (!(mesh instanceof T.Mesh)) continue
      const part = model.parts[mesh.userData.index]
      mesh.position.set(0, 0, 0).setComponent(part.axis, part.start).sub(centre)
      if (exploded) mesh.position.addScaledVector(offset.set(...part.offset), separate)
      mesh.castShadow = mesh.receiveShadow = shadows
    }
    bounds.setFromObject(group)
    const delta = bounds.getCenter(new T.Vector3()).sub(orbit.target)
    orbit.target.add(delta)
    camera.position.add(delta)
    renderer.shadowMap.needsUpdate = shadows
    // New meshes and changed bounds need the current selection and clipping plane reapplied.
    if (inspection) inspect(inspection)
    resize()
  }

  function rebuild(model: Model, style: ViewSettings["style"], showSheets: boolean) {
    group.traverse(release)
    group.clear()
    const linework = style !== "wood"
    for (const [index, part] of model.parts.entries()) {
      if (!showSheets && part.material === "board") continue
      const geo = geometry(part)
      const mesh = new T.Mesh(
        geo,
        linework
          ? new T.MeshBasicMaterial({
              color: 0xffffff,
              polygonOffset: true,
              polygonOffsetFactor: 1,
              polygonOffsetUnits: 1,
            })
          : part.material === "strap"
            ? new T.MeshStandardMaterial({ color: 0x62666a })
            : new T.MeshStandardMaterial({ map: texture(part.material), roughness: 0.92 }),
      )
      mesh.userData.index = index
      const member = model.members[index]
      mesh.name = member.cut.name
      mesh.userData.label = member.label
      const outline = new T.LineSegments(new T.EdgesGeometry(geo), edge)
      if (style === "hidden") {
        const dotted = new T.LineSegments(outline.geometry.clone(), hidden)
        dotted.computeLineDistances()
        outline.renderOrder = 1
        mesh.add(dotted)
      }
      mesh.add(outline)
      group.add(mesh)
    }
  }
  const sun = new T.DirectionalLight(0xfff6e7, 2.05)
  sun.position.set(-2400, -3500, 5600)
  sun.castShadow = false
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, {
    left: -3500,
    right: 3500,
    top: 3000,
    bottom: -3000,
    near: 10,
    far: 14000,
  })
  sun.shadow.camera.updateProjectionMatrix()
  renderer.shadowMap.autoUpdate = false
  sun.shadow.normalBias = 2
  sun.shadow.radius = 4
  scene.add(sun, new T.HemisphereLight(0xfffcf6, 0xe3d7cb, 1.68))

  const floor = new T.Mesh(
    new T.PlaneGeometry(18000, 18000),
    new T.ShadowMaterial({ opacity: 0.095 }),
  )

  floor.receiveShadow = true
  scene.add(floor)
  let width = 1,
    height = 1
  function project(x: number, y: number, z: number) {
    const v = new T.Vector3(x, y, z).project(camera)
    return [((1 + v.x) * width) / 2, ((1 - v.y) * height) / 2]
  }
  // Model, inspection and camera changes can arrive together before the next paint.
  let pendingFrame: number | undefined
  function draw() {
    pendingFrame ??= requestAnimationFrame(render)
  }
  function render() {
    pendingFrame = undefined
    if (bounds.isEmpty() || !inspection) return
    const pixelsPerUnit = (width * camera.zoom) / (camera.right - camera.left)
    hidden.scale = pixelsPerUnit
    renderer.render(scene, camera)
    if (!overlay) return
    const origin = project(0, 0, 0)
    const axes = [0, 1, 2].map((i) => {
      const v = new T.Vector3().setComponent(i, 1 / pixelsPerUnit)
      const [x, y] = project(v.x, v.y, v.z)
      return new T.Vector2(x - origin[0], y - origin[1])
    })
    const axis = ["X", "Y", "Z"]
      .map((name, i) => {
        const { x, y } = axes[i].clone().multiplyScalar(26)
        const colour = ["#b95851", "#498360", "#487cb9"][i]
        return `<path d="M0 0L${x} ${y}" stroke="${colour}" stroke-width="1.7"/><text x="${x * 1.36}" y="${y * 1.36}" fill="${colour}">${name}</text>`
      })
      .join("")
    let svg = `<g transform="translate(54 ${height - 55})" font-size="10" font-weight="600">${axis}<circle r="3" fill="#444"/></g>`
    const sx = Math.sign(camera.position.x - orbit.target.x) || 1,
      sy = Math.sign(camera.position.y - orbit.target.y) || -1
    const outwardX = axes[0].clone().multiplyScalar(sx)
    const outwardY = axes[1].clone().multiplyScalar(sy)
    const down = axes[2].clone().negate()
    const side = outwardX.clone().negate()
    function dim(
      a: number[],
      b: number[],
      label: number,
      preferred: T.Vector2,
      alternate: T.Vector2,
    ) {
      const line = new T.Vector2(b[0] - a[0], b[1] - a[1])
      const length = line.length()
      if (length < 55) return ""
      const angle = (Math.atan2(line.y, line.x) * 180) / Math.PI
      const { along, across } = dimensionOffset(line, preferred, alternate, width < 600 ? 22 : 38)
      // Keep the extension lines in the model plane. Only the text flips for readability.
      const ends = [-length / 2, length / 2]
        .map(
          (x) =>
            `<path d="M${x} 0l${along * 1.18} ${across * 1.18}M${x + along - 3} ${across + 4}l6 -8"/>`,
        )
        .join("")
      return `<g transform="translate(${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2}) rotate(${angle})"><g stroke="#72777c" stroke-width="1"><path d="M${along - length / 2} ${across}h${length}"/>${ends}</g><text transform="translate(${along} ${across}) rotate(${Math.abs(angle) > 90 ? 180 : 0})" fill="#34383c" stroke="#f7f8f9" stroke-width="9" paint-order="stroke" font-size="${width < 600 ? 11 : 13}">${label} mm</text></g>`
    }
    if (!exploded) {
      const corner = project(l * sx, d * sy, -h),
        left = project(-l * sx, d * sy, -h)
      svg +=
        dim(left, corner, l * 2, down, outwardY) +
        dim(corner, project(l * sx, -d * sy, -h), d * 2, down, outwardX) +
        dim(left, project(-l * sx, d * sy, h), h * 2, side, outwardY)
      if (opening) {
        const y = sy < 0 ? opening.front : opening.rear
        if (sy < 0) {
          const z = opening.top
          svg += dim(
            project(opening.left, y, z),
            project(opening.left + opening.width, y, z),
            +opening.width.toFixed(1),
            down,
            outwardY.clone().negate(),
          )
        }
        svg += dim(
          project(-opening.left * 0.75, y, opening.top - opening.height),
          project(-opening.left * 0.75, y, opening.top),
          +opening.height.toFixed(2),
          axes[0].clone().negate(),
          outwardY,
        )
      }
    }
    if (inspection.labels) {
      const used: number[][] = []
      for (const mesh of group.children) {
        if (!mesh.visible) continue
        const box = new T.Box3().setFromObject(mesh)
        if (plane)
          box.max.setComponent(
            inspection.axis,
            Math.min(box.max.getComponent(inspection.axis), plane.constant),
          )
        if (box.isEmpty()) continue
        const centre = box.getCenter(new T.Vector3())
        const [x, y] = project(centre.x, centre.y, centre.z)
        let line = y
        while (used.some(([a, b]) => Math.abs(a - x) < 95 && Math.abs(b - line) < 16)) line += 17
        used.push([x, line])
        svg +=
          '<path stroke="#555" d="M' +
          x +
          " " +
          y +
          "V" +
          line +
          '"/><text x="' +
          x +
          '" y="' +
          line +
          '" font-size="11" stroke="white" stroke-width="4" paint-order="stroke">' +
          mesh.userData.label +
          "</text>"
      }
    }
    const marks = points.map((p) => project(p.x, p.y, p.z))
    if (marks.length === 2)
      svg += `<path d="M${marks[0]}L${marks[1]}" stroke="black" stroke-width="2"/>`
    for (const [x, y] of marks) svg += `<circle cx="${x}" cy="${y}" r="4" stroke="white"/>`
    overlay.innerHTML = svg
  }

  function resize() {
    if (bounds.isEmpty()) return
    width = canvas.clientWidth || 1
    height = canvas.clientHeight || 1
    renderer.setSize(width, height, false)
    const size = bounds.getSize(new T.Vector3())
    const vertical = Math.max(size.z + 0.48 * size.y + 0.24 * size.x, size.y)
    let world = Math.max(
      vertical * 1.36,
      ((Math.hypot(size.x, size.y) * height) / width) * (width < 600 ? 1.37 : 1.25),
    )
    if (exploded) {
      // The corners of the combined bounds are mostly empty between layers.
      // Fit the individual profiles in camera space to keep small parts legible.
      camera.updateMatrixWorld()
      const projected = new T.Box3()
      const point = new T.Vector3()
      for (const mesh of group.children) {
        if (!(mesh instanceof T.Mesh)) continue
        const vertices = mesh.geometry.attributes.position
        for (let i = 0; i < vertices.count; i++) {
          point
            .fromBufferAttribute(vertices, i)
            .add(mesh.position)
            .applyMatrix4(camera.matrixWorldInverse)
          projected.expandByPoint(point)
        }
      }
      const extent = projected.getSize(new T.Vector3())
      const availableHeight = Math.max(height * 0.55, height - 200)
      world = Math.max((extent.y * height) / availableHeight, ((extent.x * height) / width) * 1.12)
      const centre = projected.getCenter(new T.Vector3())
      centre.z = 0
      centre.applyQuaternion(camera.quaternion)
      camera.position.add(centre)
      orbit.target.add(centre)
    }
    camera.top = world / 2
    camera.bottom = -world / 2
    camera.right = (world * width) / height / 2
    camera.left = -camera.right
    camera.updateProjectionMatrix()
    draw()
  }
  function view(name: View) {
    const directions: Record<View, XYZ> = {
      Isometric: [0.56, -1, 0.49],
      Front: [0, -1, 0],
      Right: [1, 0, 0],
      Top: [0, -0.00001, 1],
    }
    bounds.getCenter(orbit.target)
    camera.position
      .set(...directions[name])
      .normalize()
      .multiplyScalar(11000)
      .add(orbit.target)
    camera.zoom = 1
    camera.updateProjectionMatrix()
    orbit.update()
    resize()
  }
  view("Isometric")
  orbit.addEventListener("change", draw)
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  function inspect(next: Inspection) {
    if (
      inspection &&
      (inspection.axis !== next.axis ||
        inspection.slice !== next.slice ||
        inspection.hiddenNames !== next.hiddenNames)
    ) {
      renderer.shadowMap.needsUpdate = renderer.shadowMap.enabled
      points = []
      next.distance(null)
    }
    if (!next.measure) points = []
    inspection = next
    plane =
      next.axis < 0
        ? undefined
        : new T.Plane(
            new T.Vector3().setComponent(next.axis, -1),
            bounds.min.getComponent(next.axis) +
              (bounds.getSize(new T.Vector3()).getComponent(next.axis) * next.slice) / 100,
          )
    renderer.clippingPlanes = plane ? [plane] : []
    floor.visible = !plane && !exploded && edge.opacity < 1
    for (const mesh of group.children) {
      mesh.visible = !next.hiddenNames.includes(mesh.name)
      if (mesh instanceof T.Mesh) {
        if (preview) {
          // Ghost surrounding parts so both panels and rails can stay in place over the joists.
          const ghost = next.selection.length > 0 && !next.selection.includes(mesh.userData.index)
          mesh.material.colorWrite = !ghost
          mesh.material.depthWrite = !ghost
          for (const outline of mesh.children) {
            if (!(outline instanceof T.LineSegments)) continue
            if (outline.material === hidden) outline.visible = next.selection.length === 0
            else outline.material = ghost ? faint : edge
          }
        }
        mesh.material.side = plane ? T.DoubleSide : T.FrontSide
        mesh.material.color.set(next.selection.includes(mesh.userData.index) ? 0x505860 : 0xffffff)
      }
    }
    draw()
  }
  return {
    update,
    inspect,
    view,
    zoom(factor: number) {
      camera.zoom = T.MathUtils.clamp(camera.zoom * factor, 0.25, 10)
      camera.updateProjectionMatrix()
      draw()
    },
    dispose() {
      canvas.removeEventListener("pointerdown", down)
      canvas.removeEventListener("pointerup", up)
      observer.disconnect()
      if (pendingFrame !== undefined) cancelAnimationFrame(pendingFrame)
      orbit.dispose()
      scene.traverse(release)
      hidden.dispose()
      faint.dispose()
      edge.dispose()
      textures.board?.dispose()
      textures.pine?.dispose()
      sun.shadow.dispose()
      renderer.dispose()
    },
  }
}
