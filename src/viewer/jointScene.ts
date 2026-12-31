import * as T from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { diameter, type Joint, type Nail } from "../design/fasteners.ts"
import type { Model } from "../design/workbench.ts"
import { geometry } from "./geometry.ts"

export type JointView = {
  model: Model
  joints: Joint[]
  joint: Joint
  active?: Nail
  whole: boolean
  transparent: boolean
  exploded: boolean
  visible: boolean
  pick: (joint: Joint, nail: Nail) => void
}

/** Inspect the two actual swept profiles around a fixing. Keep one WebGL
 * context as users step between repeated joints and the full assembly. */
export function jointScene(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 40000)
  camera.up.set(0, 0, 1)
  const orbit = new OrbitControls(camera, canvas)
  const group = new T.Group()
  scene.add(group, new T.HemisphereLight(0xffffff, 0xcccccc, 2))
  const sun = new T.DirectionalLight(0xffffff, 2)
  sun.position.set(1, -2, 4)
  scene.add(sun)
  let state: JointView | undefined
  let size = 240
  const render = () => renderer.render(scene, camera)
  function resize() {
    const width = canvas.clientWidth || 1,
      height = canvas.clientHeight || 1
    renderer.setSize(width, height, false)
    camera.top = size / 2
    camera.bottom = -camera.top
    camera.right = (camera.top * width) / height
    camera.left = -camera.right
    camera.updateProjectionMatrix()
    render()
  }
  // Nail meshes keep individual picking data but share resources until the scene closes.
  const cylinders = new Map<string, T.CylinderGeometry>()
  const finishes = new Map<number, T.MeshBasicMaterial>()
  function clear() {
    group.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.LineSegments) {
        if (o.userData.nail) return
        o.geometry.dispose()
        o.material.dispose()
      }
    })
    group.clear()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  orbit.addEventListener("change", render)
  const ray = new T.Raycaster()
  const start = new T.Vector2()
  function down(e: PointerEvent) {
    start.set(e.clientX, e.clientY)
  }
  function up(e: PointerEvent) {
    if (start.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 4) return
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      camera,
    )
    const hit = ray.intersectObjects(group.children, true).find((h) => h.object.userData.nail)
    if (hit) state?.pick(hit.object.userData.joint, hit.object.userData.nail)
  }
  canvas.addEventListener("pointerdown", down)
  canvas.addEventListener("pointerup", up)
  function update(next: JointView) {
    const { model, joint, active, whole, transparent, visible, exploded } = next
    const refit =
      state?.joint !== joint ||
      state.whole !== whole ||
      state.exploded !== exploded ||
      state.active !== active
    state = next
    clear()
    const head = new T.Vector3(...(active?.head ?? model.centre))
    const axis = active
      ? new T.Vector3(...active.tip).sub(head).normalize()
      : new T.Vector3(0, 0, -1)
    const separation = exploded && !whole ? 45 : 0
    for (const [i, part] of model.parts.entries()) {
      if (!whole && !joint.parts.includes(i)) continue
      const geo = geometry(part)
      const mesh = new T.Mesh(
        geo,
        new T.MeshStandardMaterial({
          color: 0xe2e5e7,
          transparent,
          opacity: transparent ? 0.18 : 1,
          depthWrite: !transparent,
        }),
      )
      mesh.position.setComponent(part.axis, part.start)
      if (whole && exploded) mesh.position.add(new T.Vector3(...part.offset))
      if (!whole && i === joint.parts[0]) mesh.position.addScaledVector(axis, -separation)
      mesh.add(
        new T.LineSegments(
          new T.EdgesGeometry(geo),
          new T.LineBasicMaterial({
            color: 0x364049,
            transparent: true,
            opacity: transparent ? 0.45 : 0.8,
          }),
        ),
      )
      group.add(mesh)
    }
    if (visible)
      for (const item of whole ? next.joints : [joint]) {
        for (const nail of item.nails) {
          const origin = new T.Vector3(...nail.head)
          const direction = new T.Vector3(...nail.tip).sub(origin).normalize()
          if (whole && exploded) origin.add(new T.Vector3(...model.parts[item.parts[0]].offset))
          origin.addScaledVector(direction, -separation)
          const colour = item.issues.length ? 0x932d1d : nail === active ? 0x00675b : 0x212328
          const rotation = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), direction)
          function cylinder(top: number, bottom: number, height: number, offset: number) {
            const key = [top, bottom, height].join(":")
            let shape = cylinders.get(key)
            if (!shape) {
              shape = new T.CylinderGeometry(top, bottom, height, 12)
              cylinders.set(key, shape)
            }
            let finish = finishes.get(colour)
            if (!finish) {
              finish = new T.MeshBasicMaterial({ color: colour })
              finishes.set(colour, finish)
            }
            const mesh = new T.Mesh(shape, finish)
            mesh.position.copy(origin).addScaledVector(direction, offset)
            mesh.quaternion.copy(rotation)
            mesh.userData = { joint: item, nail }
            group.add(mesh)
          }
          cylinder(diameter / 2, diameter / 2, nail.length - 5, (nail.length - 5) / 2)
          cylinder(0, diameter / 2, 5, nail.length - 2.5)
          cylinder(3.5, 3.5, 1.5, -0.75)
        }
      }
    if (refit) {
      const bounds = new T.Box3().setFromObject(group)
      const focus =
        whole || !active
          ? bounds.getCenter(new T.Vector3())
          : head.addScaledVector(axis, active.length / 2 - separation)
      const extent = bounds.getSize(new T.Vector3())
      size =
        whole || !active
          ? Math.max(
              extent.z + extent.y * 0.6 + extent.x * 0.25,
              (Math.hypot(extent.x, extent.y) * canvas.clientHeight) / (canvas.clientWidth || 1),
            ) * 1.25
          : 220
      orbit.target.copy(focus)
      const eye = whole
        ? new T.Vector3(0.56, -1, 0.49)
        : axis.z
          ? new T.Vector3(0.65, -1, 0.75)
          : new T.Vector3(axis.y ? 1 : 0, -(axis.x ? 1 : 0), 0.46).addScaledVector(axis, -0.65)
      camera.position.copy(eye.normalize().multiplyScalar(12000)).add(focus)
      camera.zoom = 1
      orbit.update()
    }
    resize()
  }
  return {
    update,
    dispose() {
      observer.disconnect()
      canvas.removeEventListener("pointerdown", down)
      canvas.removeEventListener("pointerup", up)
      orbit.dispose()
      clear()
      for (const shape of cylinders.values()) shape.dispose()
      for (const finish of finishes.values()) finish.dispose()
      renderer.dispose()
    },
  }
}
