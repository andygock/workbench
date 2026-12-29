import * as T from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import type { Assembly, Part, XYZ } from "./design.ts"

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
/** Map profile coordinates back to CAD axes, keeping the extrusion winding intact. */
export function geometry(part: Part) {
  const shape = new T.Shape(part.profile.map(([x, y]) => new T.Vector2(x, y)))
  const geo = new T.ExtrudeGeometry(shape, { depth: part.depth, bevelEnabled: false })
  if (part.axis === 1) geo.rotateX(Math.PI / 2).translate(0, part.depth, 0)
  if (part.axis === 0)
    geo.applyMatrix4(
      new T.Matrix4().makeBasis(
        new T.Vector3(0, 1, 0),
        new T.Vector3(0, 0, 1),
        new T.Vector3(1, 0, 0),
      ),
    )
  geo.computeBoundingBox()
  if (!geo.boundingBox) throw new Error("Empty geometry")
  const sizes = geo.boundingBox.getSize(new T.Vector3()).toArray()
  const order = [0, 1, 2].sort((a, b) => sizes[b] - sizes[a])
  const { position, uv } = geo.attributes
  for (let i = 0; i < position.count; i++) {
    const [a, b, c] = order.map((j) => position.getComponent(i, j))
    uv.setXY(i, a / 820, (b + c) / 410)
  }
  return geo
}
type Model = Assembly & { centre: XYZ }
export type View = "Isometric" | "Front" | "Right" | "Top"
/** Render on demand. Return controls and a teardown for React's effect lifecycle. */
export function mount(canvas: HTMLCanvasElement, overlay: SVGSVGElement) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 40000)
  camera.up.set(0, 0, 1)
  const orbit = new OrbitControls(camera, canvas)
  orbit.minZoom = 0.25
  orbit.maxZoom = 10
  const textures = { board: surface(true), pine: surface(false) }
  const edge = new T.LineBasicMaterial({ color: 0x482409, transparent: true, opacity: 0.36 })
  const group = new T.Group()
  scene.add(group)
  let exploded = false
  let l = 0,
    d = 0,
    h = 0
  const bounds = new T.Box3()
  function release(obj: T.Object3D) {
    if (obj instanceof T.Mesh || obj instanceof T.LineSegments) {
      obj.geometry.dispose()
      if (obj.material !== edge) obj.material.dispose()
    }
  }
  // Reuse the WebGL context, textures and camera as dimensions change.
  function update(model: Model, separate: boolean, showSheets: boolean) {
    group.traverse(release)
    group.clear()
    exploded = separate
    ;[l, d, h] = model.size.map((n) => n / 2)
    const linework = !exploded && !showSheets
    floor.visible = !exploded && !linework
    edge.color.set(linework ? 0x111111 : 0x482409)
    edge.opacity = linework ? 1 : 0.36
    floor.position.z = -h - 1
    for (const part of model.parts) {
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
          : new T.MeshStandardMaterial({ map: textures[part.material], roughness: 0.92 }),
      )
      mesh.position.setComponent(part.axis, part.start)
      mesh.position.sub(new T.Vector3(...model.centre))
      if (exploded) mesh.position.add(new T.Vector3(...part.offset))
      mesh.castShadow = mesh.receiveShadow = !exploded && !linework
      mesh.add(new T.LineSegments(new T.EdgesGeometry(geo), edge))
      group.add(mesh)
    }
    bounds.setFromObject(group)
    const delta = bounds.getCenter(new T.Vector3()).sub(orbit.target)
    orbit.target.add(delta)
    camera.position.add(delta)
    renderer.shadowMap.needsUpdate = true
    resize()
  }
  const sun = new T.DirectionalLight(0xfff6e7, 2.05)
  sun.position.set(-2400, -3500, 5600)
  sun.castShadow = true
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
  function draw() {
    if (bounds.isEmpty()) return
    renderer.render(scene, camera)
    const origin = project(0, 0, 0)
    const axis = ["X", "Y", "Z"]
      .map((name, i) => {
        const v = new T.Vector3().setComponent(
          i,
          (26 * (camera.right - camera.left)) / width / camera.zoom,
        )
        const [x, y] = project(v.x, v.y, v.z).map((n, j) => n - origin[j])
        const colour = ["#b95851", "#498360", "#487cb9"][i]
        return `<path d="M0 0L${x} ${y}" stroke="${colour}" stroke-width="1.7"/><text x="${x * 1.36}" y="${y * 1.36}" fill="${colour}">${name}</text>`
      })
      .join("")
    let svg = `<g transform="translate(54 ${height - 55})" font-size="10" font-weight="600">${axis}<circle r="3" fill="#444"/></g>`
    const sx = Math.sign(camera.position.x - orbit.target.x) || 1,
      sy = Math.sign(camera.position.y - orbit.target.y) || -1
    function dim(a: number[], b: number[], label: number) {
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        length = Math.hypot(dx, dy)
      if (length < 55) return ""
      let angle = (Math.atan2(dy, dx) * 180) / Math.PI
      const sign = Math.sign(dx * (a[1] - origin[1]) - dy * (a[0] - origin[0])) || 1
      const off = (width < 600 ? 22 : 38) * sign * (Math.abs(angle) > 90 ? -1 : 1)
      if (Math.abs(angle) > 90) angle += 180
      return `<g transform="translate(${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2}) rotate(${angle})"><g stroke="#72777c" stroke-width="1"><path d="M${-length / 2} ${off}h${length}"/>${[-length / 2, length / 2].map((x) => `<path d="M${x} 0V${off * 1.22}M${x - 3} ${off + 4}l6 -8"/>`).join("")}</g><text y="${off}" fill="#34383c" stroke="#f7f8f9" stroke-width="9" paint-order="stroke" font-size="${width < 600 ? 11 : 13}">${label} mm</text></g>`
    }
    if (!exploded) {
      const corner = project(l * sx, d * sy, -h),
        left = project(-l * sx, d * sy, -h)
      svg +=
        dim(left, corner, l * 2) +
        dim(corner, project(l * sx, -d * sy, -h), d * 2) +
        dim(left, project(-l * sx, d * sy, h), h * 2)
    }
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
  return {
    update,
    view,
    zoom(factor: number) {
      camera.zoom = T.MathUtils.clamp(camera.zoom * factor, 0.25, 10)
      camera.updateProjectionMatrix()
      draw()
    },
    dispose() {
      observer.disconnect()
      orbit.dispose()
      scene.traverse(release)
      edge.dispose()
      textures.board.dispose()
      textures.pine.dispose()
      sun.shadow.dispose()
      renderer.dispose()
    },
  }
}
