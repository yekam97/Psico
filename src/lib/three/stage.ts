// Escenario 3D: cámara, luces, etiquetas y vuelo de cámara. Solo dibuja cuando
// algo cambia, para no gastar batería con la historia abierta todo el día.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { free } from "./shapes";

export type View = [dir: number[], target: number[], span: number[]];
export interface Tag { text: string; obj: THREE.Object3D; off?: THREE.Vector3; kind?: string; when?: () => boolean; el?: HTMLElement }
export interface Model { root: THREE.Object3D; tick(dt: number, still: boolean): boolean; targets(): THREE.Object3D[]; tags(): Tag[]; /** La persona tocó el modelo. */ wake?(): void }
interface Fly { k: number; from: THREE.Spherical; to: THREE.Spherical; t0: THREE.Vector3; t: THREE.Vector3 }

export class Stage {
  onPick?: (hit: THREE.Intersection) => void;
  /** El equipo dibuja demasiado lento para trabajar cómodo. */
  onSlow?: () => void;
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(32, 1, .1, 2000); private controls: OrbitControls;
  private list: Tag[] = []; private view: View | null = null; private fly: Fly | null = null; private touched = false; private dirty = 3; private seen = true;
  private still = matchMedia("(prefers-reduced-motion: reduce)").matches; private clean: (() => void)[] = []; private pace: number[] = []; private was = false; private far = 100;

  constructor(private el: HTMLElement, private labels: HTMLElement, private model: Model) {
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }), dom = r.domElement;
    r.setPixelRatio(Math.min(2, devicePixelRatio)); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; el.prepend(dom);
    const pm = new THREE.PMREMGenerator(r), room = new RoomEnvironment(); this.scene.environment = pm.fromScene(room, .04).texture; this.scene.environmentIntensity = .55; free(room); pm.dispose();
    const key = new THREE.DirectionalLight(0xfff4e6, 2.1), rim = new THREE.DirectionalLight(0x8fd8ff, 1.3); key.position.set(-3, 5, 6); rim.position.set(5, 2, -5); this.scene.add(key, rim, model.root);
    const c = this.controls = new OrbitControls(this.camera, dom); c.enableDamping = true; c.dampingFactor = .09; c.enablePan = false;
    // La rueda y el arrastre vertical siguen moviendo la página; para acercar hay botones
    c.enableZoom = false; dom.style.touchAction = "pan-y";
    c.addEventListener("start", () => { this.fly = null; this.touched = true; model.wake?.(); });
    const size = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; r.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); if (this.view && !this.touched) this.look(this.view, true); this.redraw(); };
    const box = new ResizeObserver(size); box.observe(el); const sight = new IntersectionObserver((e) => { this.seen = e[e.length - 1].isIntersecting; this.redraw(); }); sight.observe(el); size();
    let down: number[] | null = null;
    const press = (e: PointerEvent) => { down = [e.clientX, e.clientY]; }, lift = (e: PointerEvent) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 7) this.pick(e); down = null; };
    dom.addEventListener("pointerdown", press); dom.addEventListener("pointerup", lift);
    this.clean.push(() => box.disconnect(), () => sight.disconnect());
    let last = performance.now(); r.setAnimationLoop((now) => { const ms = now - last; last = now; if (this.seen && el.clientWidth) this.tick(ms); });
  }
  redraw() { this.dirty = 3; }
  /** `span` = ancho y alto que deben caber; se ve igual en celular y en computador. */
  look(view: View, now = false) {
    this.view = view; if (!now) this.touched = false; this.redraw();
    const [dir, at, span] = view, t = new THREE.Vector3().fromArray(at), f = Math.tan(this.camera.fov * Math.PI / 360), d = Math.max(span[1] / 2 / f, span[0] / 2 / f / this.camera.aspect), p = (this.far = d, new THREE.Vector3()).fromArray(dir).normalize().multiplyScalar(d).add(t);
    if (now || this.still) { this.camera.position.copy(p); this.controls.target.copy(t); this.fly = null; return; }
    const from = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target)), to = new THREE.Spherical().setFromVector3(p.clone().sub(t));
    if (to.theta - from.theta > Math.PI) to.theta -= 2 * Math.PI; if (from.theta - to.theta > Math.PI) to.theta += 2 * Math.PI;
    this.fly = { k: 0, from, to, t0: this.controls.target.clone(), t };
  }
  zoom(k: number) { const t = this.controls.target, v = this.camera.position.clone().sub(t); v.setLength(Math.min(this.far * 2.2, Math.max(this.far * .25, v.length() * k))); this.camera.position.copy(t).add(v); this.fly = null; this.touched = true; this.redraw(); }
  tags() {
    this.list = this.model.tags(); this.labels.replaceChildren(...this.list.map((t) => { const s = document.createElement("span"); s.textContent = t.text; s.className = t.kind || ""; t.el = s; return s; })); this.redraw();
  }
  private pick(e: PointerEvent) {
    const b = this.renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), this.camera);
    const hit = ray.intersectObjects(this.model.targets(), false)[0]; if (hit) this.onPick?.(hit);
  }
  private tick(ms: number) {
    const dt = Math.min(.05, ms / 1000), F = this.fly;
    if (F) {
      F.k = Math.min(1, F.k + Math.min(.12, ms / 1000) / .9); const e = 1 - (1 - F.k) ** 3, m = (a: number, b: number) => a + (b - a) * e;
      this.controls.target.lerpVectors(F.t0, F.t, e); this.camera.position.setFromSphericalCoords(m(F.from.radius, F.to.radius), m(F.from.phi, F.to.phi), m(F.from.theta, F.to.theta)).add(this.controls.target); if (F.k === 1) this.fly = null;
    }
    const moved = this.controls.update(dt), busy = this.model.tick(dt, this.still), on = !!F || moved || busy || this.dirty > 0;
    if (on && this.was && this.onSlow && document.visibilityState === "visible") { this.pace.push(ms); if (this.pace.length === 14) { const mid = [...this.pace].sort((a, b) => a - b)[7]; if (mid > 140) this.onSlow(); this.pace = []; } }
    this.was = on; if (!on) return; if (this.dirty > 0) this.dirty--;
    this.renderer.render(this.scene, this.camera);
    const w = this.el.clientWidth, h = this.el.clientHeight, v = new THREE.Vector3();
    for (const t of this.list) { t.obj.getWorldPosition(v); if (t.off) v.add(t.off); v.project(this.camera); const show = v.z < 1 && Math.abs(v.x) < .97 && Math.abs(v.y) < .97 && (!t.when || t.when()); t.el!.style.opacity = show ? "1" : "0"; t.el!.style.transform = `translate(${(v.x + 1) / 2 * w}px,${(1 - v.y) / 2 * h}px) translate(-50%,-50%)`; }
  }
  dispose() {
    this.renderer.setAnimationLoop(null); this.clean.forEach((f) => f()); this.controls.dispose(); free(this.model.root); this.scene.environment?.dispose(); this.labels.replaceChildren(); this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove();
  }
}
