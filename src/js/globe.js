import * as THREE from 'three'
import land from './land.js'
import { home, servers } from './data.js'

const at = (lat, lon, r = 1) => {
  const a = lat * Math.PI / 180, b = lon * Math.PI / 180
  return new THREE.Vector3(Math.cos(a) * Math.sin(b) * r, Math.sin(a) * r, Math.cos(a) * Math.cos(b) * r)
}

export function createGlobe(box, onPick) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  box.append(renderer.domElement)
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 10)
  camera.position.z = 4.1
  const world = new THREE.Group()
  world.rotation.order = 'XYZ'
  scene.add(world)

  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.985, 64, 48), new THREE.MeshBasicMaterial())
  world.add(ball)
  // soft edge light
  const rim = new THREE.Mesh(new THREE.SphereGeometry(1.13, 64, 48), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 n; void main(){ n=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 n; void main(){ float a=pow(max(0.,-n.z),2.2); gl_FragColor=vec4(.96,.22,.22,a*.55); }',
  }))
  scene.add(rim)

  const spot = new THREE.CircleGeometry(0.0085, 8)
  const dots = new THREE.InstancedMesh(spot, new THREE.MeshBasicMaterial(), land.length / 2)
  const o = new THREE.Object3D()
  for (let i = 0; i < land.length; i += 2) {
    o.position.copy(at(land[i], land[i + 1])); o.lookAt(o.position.clone().multiplyScalar(2)); o.updateMatrix()
    dots.setMatrixAt(i / 2, o.matrix)
  }
  world.add(dots)

  const pinGeo = new THREE.SphereGeometry(0.018, 14, 10)
  const pins = servers.map((s) => {
    const m = new THREE.Mesh(pinGeo, new THREE.MeshBasicMaterial({ color: '#f53838' }))
    m.position.copy(at(s.lat, s.lon, 1.012)); m.userData.server = s
    world.add(m)
    return m
  })
  const you = new THREE.Mesh(pinGeo, new THREE.MeshBasicMaterial({ color: '#1a8f57' }))
  you.position.copy(at(home.lat, home.lon, 1.015)); you.scale.setScalar(1.3)
  world.add(you)

  let arc, packet, curve, picked, connected = false, visible = false
  let ry = -home.lon * Math.PI / 180, rx = 0.35, ty = ry, tx = rx, idle = 0

  function select(s) {
    picked = s
    if (arc) { world.remove(arc, packet); arc.geometry.dispose() }
    const a = at(home.lat, home.lon), b = at(s.lat, s.lon), gap = a.angleTo(b)
    const pts = Array.from({ length: 41 }, (_, i) => {
      const t = i / 40, k = Math.sin(gap) || 1
      const p = a.clone().multiplyScalar(Math.sin((1 - t) * gap) / k).add(b.clone().multiplyScalar(Math.sin(t * gap) / k))
      return p.normalize().multiplyScalar(1.012 + Math.sin(t * Math.PI) * gap * 0.16)
    })
    curve = new THREE.CatmullRomCurve3(pts)
    arc = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.006, 6), new THREE.MeshBasicMaterial({ transparent: true }))
    packet = new THREE.Mesh(pinGeo, new THREE.MeshBasicMaterial({ color: '#1a8f57' }))
    world.add(arc, packet)
    paint()
    // turn the middle of the route to the front, the short way round
    const m = curve.getPoint(0.5).normalize()
    const want = -Math.atan2(m.x, m.z)
    ty = ry + Math.atan2(Math.sin(want - ry), Math.cos(want - ry))
    tx = THREE.MathUtils.clamp(Math.asin(m.y), -0.9, 0.9)
    idle = 0
    if (calm) { ry = ty; rx = tx }
    draw()
  }
  function paint() {
    const dark = document.documentElement.classList.contains('dark')
    ball.material.color.set(dark ? '#1a2236' : '#f6f7fa')
    dots.material.color.set(dark ? '#66759a' : '#a9b1c2')
    if (arc) { arc.material.color.set(connected ? '#1a8f57' : '#f53838'); arc.material.opacity = connected ? 1 : 0.55; packet.visible = connected }
    pins.forEach((p) => p.scale.setScalar(p.userData.server === picked ? 1.9 : 1))
    draw()
  }
  function draw() {
    world.rotation.set(rx, ry, 0)
    renderer.render(scene, camera)
  }

  new ResizeObserver(() => {
    const w = box.clientWidth, h = box.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); draw()
  }).observe(box)

  // drag to turn, tap a red pin to choose it
  const el = renderer.domElement, ray = new THREE.Raycaster()
  ray.params.Mesh = {}
  let from
  el.style.cssText = 'touch-action:pan-y;cursor:grab;display:block'
  el.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY, moved: 0 }; el.setPointerCapture(e.pointerId) })
  el.addEventListener('pointermove', (e) => {
    if (!from) return
    const dx = e.clientX - from.x, dy = e.clientY - from.y
    from.moved += Math.abs(dx) + Math.abs(dy); from.x = e.clientX; from.y = e.clientY
    ty = ry += dx * 0.006; tx = rx = THREE.MathUtils.clamp(rx + dy * 0.006, -1.1, 1.1); idle = 0
    draw()
  })
  el.addEventListener('pointerup', (e) => {
    if (from && from.moved < 6) {
      const r = el.getBoundingClientRect(), p = new THREE.Vector3()
      let best, far = 26
      pins.forEach((m) => {
        m.getWorldPosition(p)
        if (p.z < 0.2) return
        p.project(camera)
        const d = Math.hypot((p.x + 1) / 2 * r.width + r.left - e.clientX, (1 - p.y) / 2 * r.height + r.top - e.clientY)
        if (d < far) { far = d; best = m.userData.server }
      })
      if (best) onPick(best)
    }
    from = null
  })
  el.addEventListener('pointercancel', () => { from = null })

  let last = 0
  function loop(t) {
    if (!visible) return
    requestAnimationFrame(loop)
    const dt = Math.min(0.05, (t - last) / 1000); last = t
    idle += dt
    if (!from) {
      if (idle > 6 && !connected) ty += dt * 0.08
      ry = THREE.MathUtils.damp(ry, ty, 4, dt); rx = THREE.MathUtils.damp(rx, tx, 4, dt)
    }
    if (connected && packet) packet.position.copy(curve.getPoint((t / 1600) % 1))
    you.scale.setScalar(1.3 + Math.sin(t / 300) * 0.3)
    draw()
  }
  // only animate while the globe is on screen
  new IntersectionObserver(([e]) => {
    const start = e.isIntersecting && !visible
    visible = e.isIntersecting && !calm
    if (start && visible) { last = performance.now(); requestAnimationFrame(loop) }
  }).observe(box)

  return { select, paint, setConnected(v) { connected = v; paint() } }
}
