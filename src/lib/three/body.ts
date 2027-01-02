// Cuerpo 3D con órganos que se mueven según los signos dictados.
import * as THREE from "three";
import { ago, type BodyFacts, type BodyType } from "@/lib/voice/body";
import type { Finding } from "@/lib/voice/parser";
import { free, loft, mat, mix, smooth } from "./shapes";
import type { Tag, View } from "./stage";
import { ball, blend, type Field, glassSkin, limb, mirrored, skin } from "./volume";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/* Zonas en el cuerpo adulto: x hacia la izquierda del paciente, y desde el piso (1 = 10 cm) */
const PAIN: Record<string, number[]> = { cabeza: [0, 16.7], cuello: [0, 15.05], pecho: [0, 13.3], abdomen: [0, 10.9], espalda: [0, 12.6, -1], hombro: [1.72, 13.95], codo: [2.42, 11.35], muneca: [2.78, 9.3], mano: [2.92, 8.5], cadera: [1.2, 9.6], rodilla: [.86, 5.1], tobillo: [.86, .95], pie: [.88, .4] };
const REGIONS: Record<string, number[]> = { "hipocondrio derecho": [-.95, 11.85], epigastrio: [0, 11.95], "hipocondrio izquierdo": [.95, 11.85], "flanco derecho": [-1.02, 10.9], ombligo: [0, 10.75], "flanco izquierdo": [1.02, 10.9], "fosa iliaca derecha": [-.85, 9.95], hipogastrio: [0, 9.75], "fosa iliaca izquierda": [.85, 9.95], "ingle derecha": [-.62, 9.15], "ingle izquierda": [.62, 9.15] };

export class Body {
  root = new THREE.Group(); inside = true;
  private world = new THREE.Group(); private child: boolean; private weeks: number | null = null; private lie = ""; private pulse = 0; private breath = 0; private beat = 0; private air = 0; private awake = 0; private time = 0;
  private marks = new THREE.Group(); private fetus: THREE.Group | null = null; private glass = glassSkin(0x8fd0ee, .1, .8); private solid = mat(0x6fa9c9, { roughness: .55, clearcoat: .2 });
  private f!: Field; private mesh!: THREE.Mesh; private top = 17.7; private org: Record<string, THREE.Mesh> = {}; private inner = new THREE.Group(); private ruler: THREE.Object3D | null = null; private cm: number | null = null; private spots: Tag[] = []; private extra: Tag[] = []; private sides: Tag[];

  constructor(private type: BodyType) {
    this.child = type === "ped"; this.root.add(this.world); this.world.add(this.marks, this.inner); this.make(); this.organs();
    // El lado siempre a la vista: al girar el cuerpo es fácil confundirlo
    const [x, y] = ({ med: [2.9, 6.9], ped: [2.2, 4.9], gine: [2.5, 13.9], anes: [1.9, 11.2], cir: [1.45, 8.7] } as Record<BodyType, number[]>)[type];
    this.sides = [-1, 1].map((s) => { const o = new THREE.Object3D(); o.position.set(s * x, y, 0); this.root.add(o); return { text: s < 0 ? "Derecha" : "Izquierda", obj: o, kind: "side" }; });
  }
  private Y(y: number) { return this.child ? (y < 9.2 ? y * .72 : 9.2 * .72 + (y - 9.2) * .8) : y; }
  private X(x: number) { return this.child ? x * .74 : x; }
  private shape(): Field {
    const y = (v: number) => this.Y(v), x = (v: number) => this.X(v), k = this.child ? .82 : 1, L = (a: number[], b: number[], r1: number, r2: number) => limb([x(a[0]), y(a[1]), a[2] || 0], [x(b[0]), y(b[1]), b[2] || 0], r1 * k, r2 * k), hy = y(16.35) + (this.child ? .25 : 0), h = this.child ? 1.02 : 1;
    const g = this.weeks ? smooth(8, 40, this.weeks) : 0;
    const half = blend([
      ball(0, hy + .12, -.03, .74 * h, .9 * h, .86 * h), ball(0, hy - .5 * h, .2, .5 * h, .52 * h, .58 * h), limb([0, y(14.3), -.12], [0, y(15.6), 0], .47 * k, .43 * k),
      ball(0, y(13.15), 0, x(1.42), 1.6 * k, .92 * k), L([.45, 14.15, -.05], [1.62, 13.92, -.05], .42, .44), ball(0, y(11.35), 0, x(1.16), 1.35 * k, .76 * k), ball(0, y(9.75), -.03, x(1.38), .98 * k, .86 * k), ball(0, y(9.05), -.05, .42 * k, .4 * k, .5 * k), ball(x(.62), y(9.4), -.38, .72 * k, .72 * k, .62 * k),
      ...(this.type === "gine" ? [ball(.62, 13.05, .72, .5, .48, .4)] : []), ...(g ? [ball(0, mix(9.9, 10.9, g), .55 + .4 * g, .5 + .85 * g, .5 + 1.15 * g, .4 + .95 * g)] : [])
    ], .5);
    const arm = blend([L([1.82, 13.75, -.05], [2.4, 11.35, -.12], .42, .3), L([2.4, 11.35, -.12], [2.78, 9.25, .1], .31, .19), ball(x(2.52), y(10.75), -.05, .32 * k, .62 * k, .33 * k), ball(x(2.88), y(8.72), .14, .17 * k, .42 * k, .3 * k), L([2.88, 8.5, .16], [2.93, 7.95, .2], .16, .1), L([2.78, 9, .3], [2.72, 8.5, .45], .1, .08)], .22);
    const leg = blend([L([.72, 9.15, 0], [.86, 5.2, .02], .78, .44), L([.86, 5.2, .02], [.86, 1, -.12], .42, .24), ball(x(.88), y(3.85), -.22, .42 * k, 1.05 * k, .42 * k), ball(x(.86), y(5.1), .12, .42 * k, .45 * k, .42 * k), L([.86, .5, -.22], [.94, .24, .95], .28, .2)], .3);
    const a = blend([half, arm], .28), b = blend([a, leg], .3); return mirrored(b);
  }
  private make() {
    const f = this.f = this.shape(), t = this.child ? 14.2 : 17.7;
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.removeFromParent(); }
    this.mesh = new THREE.Mesh(skin(f, [-3.5, -.3, -1.6, 3.5, t, 2.8], .13), this.inside ? this.glass : this.solid); this.mesh.renderOrder = 5; this.world.add(this.mesh); this.top = t;
  }
  private surface(x: number, y: number, back?: boolean) { let z = back ? -3 : 3; for (let i = 0; i < 90; i++) { const d = this.f(x, y, z); if (d < .02) break; z += (back ? 1 : -1) * Math.max(.02, d * .7); } return V(x, y, z); }
  private organs() {
    const O = this.org, x = (v: number) => this.X(v), y = (v: number) => this.Y(v), k = this.child ? .8 : 1, G = this.inner;
    const add = (name: string, parts: Field[], blendK: number, color: number, at: number[], step = .07) => {
      const m = new THREE.Mesh(skin(blend(parts, blendK), [-1.5, -1.6, -1, 1.5, 1.6, 1], step), mat(color, { roughness: .35, clearcoat: .6, clearcoatRoughness: .3 })); m.position.set(x(at[0]), y(at[1]), at[2] * k); m.scale.setScalar(k); m.userData.s = k; G.add(m); O[name] = m; return m;
    };
    add("corazón", [ball(.02, .02, 0, .36, .42, .33), ball(.18, -.26, .06, .26, .3, .25), ball(-.2, .26, -.05, .22, .2, .2), limb([-.02, .3, 0], [.0, .72, -.03], .13, .11), limb([0, .72, -.03], [.28, .62, -.16], .11, .09), limb([.16, .3, .05], [.3, .58, -.02], .1, .08), limb([-.3, .3, -.05], [-.3, .78, -.05], .08, .08)], .16, 0xc9303a, [.2, 13.05, .22], .045);
    for (const s of [-1, 1]) add(s < 0 ? "pulmón derecho" : "pulmón izquierdo", [ball(0, .45, 0, .38, .7, .46), ball(s * .1, -.45, -.05, .5, .72, .56), ...(s > 0 ? [] : [ball(-.02, -.1, .15, .44, .5, .4)])], .3, 0xe79aa2, [s * .72, 13.25, -.08]);
    add("hígado", [ball(-.35, 0, 0, .62, .42, .46), ball(.35, .12, .05, .5, .24, .28)], .3, 0x8d3f32, [-.3, 11.75, .12]);
    add("estómago", [limb([.35, .42, -.1], [.32, -.05, 0], .24, .27), limb([.32, -.05, 0], [-.1, -.32, .08], .25, .15)], .2, 0xd98a63, [.25, 11.5, .05]);
    for (const s of [-1, 1]) add(s < 0 ? "riñón derecho" : "riñón izquierdo", [ball(0, .16, 0, .19, .24, .16), ball(0, -.16, 0, .19, .24, .16), ball(s * .08, 0, 0, .17, .3, .15)], .1, 0xa3483f, [s * .55, 11.05, -.42]);
    const pts: THREE.Vector3[] = []; for (let i = 0; i <= 90; i++) { const t = i / 90, r = Math.floor(t * 6); pts.push(V(Math.sin(t * Math.PI * 6) * (.52 - .1 * Math.abs(t - .4)), .52 - t * 1.05, .1 * Math.cos(t * Math.PI * 12) + .05 * (r % 2))); }
    const gut = O.intestino = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 260, .105, 10), mat(0xe0a08a, { roughness: .4, clearcoat: .5 })); gut.position.set(0, y(10.3), .12); gut.scale.setScalar(k); gut.userData.s = k; G.add(gut);
    const spine = new THREE.Group(), bone = mat(0xf1e6cd, { roughness: .6 }); for (let i = 0; i < 22; i++) { const v = new THREE.Mesh(loft([-.12, -.09, .09, .12].map((q, j) => ({ y: q, rx: j % 3 ? .2 : .17, rz: j % 3 ? .17 : .14 })), 16), bone); v.position.set(0, y(9.9 + i * .245), -.5 * k + .12 * Math.sin(i / 3.3)); v.scale.setScalar(k * mix(1.15, .72, i / 21)); spine.add(v); } G.add(spine);
    if (this.type === "anes") { const tr = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 16, .75), V(0, 15.95, .25), V(0, 15.2, .06), V(0, 14.05, .02)]), 60, .13, 14), mat(0x7fd6e8, { transparent: true, opacity: .85 })); G.add(tr); O["vía aérea"] = tr; for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 14.08, .02), V(s * .2, 13.8, 0), V(s * .62, 13.4, -.02)]), 20, .09, 10), tr.material); G.add(b); } }
    if (this.type === "ped") { const m = mat(0xf0c36a, { metalness: .2 }), R = new THREE.Group(); const bar = new THREE.Mesh(new THREE.BoxGeometry(.14, 15, .1), m); bar.position.y = 7.5; R.add(bar); for (let i = 0; i <= 15; i++) { const t = new THREE.Mesh(new THREE.BoxGeometry(i % 5 ? .35 : .7, .05, .1), m); t.position.set(.2, i, 0); R.add(t); } R.position.set(-3.6, 0, 0); this.root.add(R); this.ruler = new THREE.Object3D(); this.root.add(this.ruler); }
  }
  private baby() { // útero y feto esquemáticos; crecen con las semanas
    if (this.fetus) { free(this.fetus); this.fetus.removeFromParent(); this.fetus = null; } const w = this.weeks; if (!w) return;
    const head = this.lie !== "podálica" && this.lie !== "transversa", g = smooth(4, 40, w), G = this.fetus = new THREE.Group(), ut = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), glassSkin(0xffa3ae, .12, .9)); ut.renderOrder = 3;
    ut.scale.set(.32 + .95 * g, .36 + 1.25 * g, .3 + .9 * g); G.add(ut); G.position.set(0, mix(9.75, 10.95, g), .3 + .52 * g);
    if (w >= 7) {
      const side = (z: number) => [limb([-.1, -.42, z * .16], [.42, -.12, z * .2], .13, .1), limb([.42, -.12, z * .2], [.18, -.5, z * .16], .09, .07), limb([-.08, .16, z * .2], [.24, .02, z * .24], .08, .06), limb([.24, .02, z * .24], [.3, .26, z * .12], .06, .05)];
      const f = new THREE.Mesh(skin(blend([ball(.12, .56, 0, .33, .32, .29), ball(-.14, .06, 0, .25, .38, .24), ball(-.1, -.34, 0, .25, .24, .24), ...side(1), ...side(-1)], .12), [-.6, -.9, -.6, .8, 1.05, .6], .045), mat(0xf4b49c, { roughness: .5, clearcoat: .3, emissive: 0x5a2018, emissiveIntensity: .35 }));
      const s = .26 + .95 * g; f.scale.setScalar(s); f.rotation.set(0, head ? .5 : -.75, head ? Math.PI * .97 : this.lie === "transversa" ? Math.PI / 2 : 0); G.add(f);
    }
    this.world.add(G);
  }
  /** Pasa los datos vigentes al modelo. */
  show(F: BodyFacts) {
    const val = (n: string) => F.vitals[n] ? parseFloat(String(F.vitals[n].v).replace(",", ".")) || 0 : 0;
    const w = this.type === "gine" && F.preg && !F.preg.over ? F.preg.weeks : null, lie = String(F.lie?.v ?? "");
    if (w !== this.weeks || lie !== this.lie) { const grow = w !== this.weeks; this.weeks = w; this.lie = lie; if (grow) this.make(); this.baby(); for (const n of ["intestino", "estómago"]) this.org[n].visible = !(w && w > 16); }
    this.pulse = val("Pulso"); this.breath = val("Respiración"); this.cm = val("Talla") || null;
    free(this.marks); this.marks.clear(); this.spots = []; this.extra = []; this.wake();
    const when = (f: Finding) => { const a = ago(f); return a ? ` (${a})` : ""; };
    for (const f of [...F.pains, ...F.marks]) {
      const zone = f.z!, spot = PAIN[zone] ?? REGIONS[zone]; if (!spot) continue;
      const [px, py, back] = spot, x = this.X(PAIN[zone] && f.d === "D" ? -px : px), p = this.surface(x, zone === "cabeza" ? this.Y(py) + (this.child ? .2 : 0) : this.Y(py), !!back), g = new THREE.Group(); g.position.copy(p);
      if (f.k === "pain") { const v = f.v == null ? 5 : Number(f.v), r = .16 + v * .035, red = v > 6 ? 0xff2d2d : v > 3 ? 0xff7a33 : 0xffc24a; g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshBasicMaterial({ color: red }))); const h = new THREE.Mesh(new THREE.SphereGeometry(r * 2.1, 24, 16), new THREE.MeshBasicMaterial({ color: red, transparent: true, opacity: .28, depthWrite: false })); h.userData.pulse = 1; g.add(h); }
      else {
        const n = V(this.f(p.x + .05, p.y, p.z) - this.f(p.x - .05, p.y, p.z), this.f(p.x, p.y + .05, p.z) - this.f(p.x, p.y - .05, p.z), this.f(p.x, p.y, p.z + .05) - this.f(p.x, p.y, p.z - .05)).normalize(); g.quaternion.setFromUnitVectors(V(0, 0, 1), n); g.position.addScaledVector(n, .03);
        const B = (geo: THREE.BufferGeometry, c: number, o = {}) => { const m = new THREE.Mesh(geo, mat(c, o)); g.add(m); return m; };
        if (f.x === "trócar") { const m = B(new THREE.CylinderGeometry(.1, .07, 1.3, 20), 0xc7d3db, { metalness: 1, roughness: .25 }); m.rotation.x = Math.PI / 2; m.position.z = .3; const h = B(new THREE.CylinderGeometry(.2, .16, .3, 20), 0x34b8a0); h.rotation.x = Math.PI / 2; h.position.z = .95; }
        else if (f.x === "drenaje") B(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, -.2), V(0, 0, .3), V(.1, -.4, .5), V(.2, -1.2, .35), V(.2, -1.7, .4)]), 40, .06, 10), 0xffe08a, { transparent: true, opacity: .9 });
        else if (f.x === "hernia" || f.x === "masa") B(new THREE.SphereGeometry(f.x === "masa" ? .2 : .24, 28, 20), f.x === "masa" ? 0x8d4bb0 : 0xff8a4a, { roughness: .3 }).scale.z = .7;
        else { const c = f.x === "cicatriz" ? 0xf3d7c4 : 0xff3b3b, v = /iliaca|ingle/.test(zone), m = B(new THREE.CapsuleGeometry(.05, .85, 6, 12), c, { emissive: c, emissiveIntensity: .35 }); m.rotation.z = v ? (zone.endsWith("derecha") ? 1 : -1) * .85 : /hipoc/.test(zone) ? (zone.endsWith("derecho") ? -1 : 1) * 1.05 : 0; if (f.x !== "cicatriz") for (let i = -2; i < 3; i++) { const q = new THREE.Mesh(new THREE.CapsuleGeometry(.022, .2, 4, 8), m.material); q.rotation.z = m.rotation.z + Math.PI / 2; q.position.set(-Math.sin(m.rotation.z) * i * .2, Math.cos(m.rotation.z) * i * .2, .02); g.add(q); } }
      }
      this.marks.add(g); this.spots.push({ text: (f.k === "pain" ? (f.v == null ? "Dolor" : `Dolor ${f.v}`) : f.x![0].toUpperCase() + f.x!.slice(1)) + when(f), obj: g, kind: f.pend ? "pend" : f.k === "pain" ? "red" : "on", off: V(x < 0 ? -.95 : .95, .35, 0) });
    }
    this.world.scale.setScalar(this.child ? (this.cm || 118) / 10 / (this.top - .28) : 1);
    if (this.pulse) this.extra.push({ text: `Pulso ${this.pulse}${when(F.vitals.Pulso)}`, obj: this.org["corazón"], off: V(1.9, .1, 0), kind: F.vitals.Pulso.pend ? "pend" : "red", when: () => this.inside });
    if (this.breath) this.extra.push({ text: `Respira ${this.breath}${when(F.vitals["Respiración"])}`, obj: this.org["pulmón derecho"], off: V(-1.5, .4, 0), kind: F.vitals["Respiración"].pend ? "pend" : "", when: () => this.inside });
    if (this.type === "anes" && F.anes.Mallampati) this.extra.push({ text: `Mallampati ${F.anes.Mallampati.v}${when(F.anes.Mallampati)}`, obj: this.org["corazón"], off: V(1.5, 2.5, .4), kind: F.anes.Mallampati.pend ? "pend" : "on" });
    if (this.ruler) { this.ruler.position.set(-3.2, (this.cm || 118) / 10 + .35, 0); this.extra.push({ text: this.cm ? `${String(this.cm).replace(".", ",")} cm${when(F.vitals.Talla)}` : "Talla sin dato", obj: this.ruler, kind: F.vitals.Talla?.pend ? "pend" : this.cm ? "on" : "" }); }
    if (this.fetus && F.preg) this.extra.push({ text: `Semana ${F.preg.weeks}`, obj: this.fetus, off: V(2.2, .4, .4), kind: F.preg.said.pend ? "pend" : "on" });
    this.mode(this.inside);
  }
  mode(inside: boolean) { this.inside = inside; this.mesh.material = inside ? this.glass : this.solid; this.inner.visible = inside; if (this.fetus) this.fetus.visible = inside; }
  /** El corazón late 20 segundos después de cada cambio o toque, y luego descansa. */
  wake() { this.awake = 20; }
  tick(dt: number, still: boolean) {
    if (still || this.awake <= 0 || !(this.marks.children.length || this.inside && (this.pulse || this.breath))) return false;
    this.awake -= dt; this.time += dt; this.beat += dt * this.pulse / 60; this.air += dt * this.breath / 60;
    const b = this.beat % 1, H = this.org["corazón"], s = 1 + (this.pulse ? .13 * (Math.exp(-(((b - .1) / .07) ** 2)) + .55 * Math.exp(-(((b - .32) / .08) ** 2))) : 0); H.scale.setScalar(H.userData.s * s);
    const a = this.breath ? .5 - .5 * Math.cos(this.air * 2 * Math.PI) : 0; for (const n of ["pulmón derecho", "pulmón izquierdo"]) { const L = this.org[n], k = L.userData.s; L.scale.set(k * (1 + .1 * a), k * (1 + .07 * a), k * (1 + .14 * a)); }
    this.marks.traverse((m) => { if (m.userData.pulse) m.scale.setScalar(1 + .16 * Math.sin(this.time * 3.2)); });
    return true;
  }
  targets() { return [this.mesh]; }
  /** Zona tocada. En cirugía, la región del abdomen. */
  zone(hit: THREE.Intersection): { z: string; d: string } | null {
    const p = this.world.worldToLocal(hit.point.clone()), back = p.z < -.15; let best = "", d = 1e9;
    if (this.type === "cir" && !back) { for (const [n, [x, y]] of Object.entries(REGIONS)) { const e = Math.hypot(p.x - x, p.y - y); if (e < d) { d = e; best = n; } } if (d < .8) return { z: best, d: "" }; best = ""; d = 1e9; }
    for (const [n, [x, y, b]] of Object.entries(PAIN)) { if (b && !back || !b && back && (n === "pecho" || n === "abdomen")) continue; const e = Math.hypot(Math.abs(p.x) - this.X(x), p.y - this.Y(y)); if (e < d) { d = e; best = n; } }
    return { z: best, d: PAIN[best][0] ? (p.x < 0 ? "D" : "I") : "" };
  }
  tags(): Tag[] { return [...this.sides, ...this.spots, ...this.extra]; }
}

export const BODY_VIEWS: Record<string, View> = { Frente: [[.12, .04, 1], [0, 8.8, 0], [7.4, 19]], Espalda: [[.1, .04, -1], [0, 8.8, 0], [7.4, 19]], Lado: [[1, .04, .12], [0, 8.8, 0], [7.4, 19]], Tronco: [[.28, .06, 1], [0, 11.9, 0], [5.6, 7]] };
const CHILD: Record<string, View> = { Frente: [[.12, .04, 1], [-1, 7.7, 0], [7.4, 16.8]], Espalda: [[.1, .04, -1], [-1, 7.7, 0], [7.4, 16.8]], Lado: [[1, .04, .12], [-1, 7.7, 0], [7.4, 16.8]], Tronco: [[.28, .06, 1], [0, 8, 0], [4.4, 5.6]] };
export const viewsOf = (t: BodyType) => t === "ped" ? CHILD : BODY_VIEWS;
/** Por dónde empieza cada especialidad. */
export const startOf = (t: BodyType): View => t === "gine" ? [[.8, .05, 1], [0, 11.3, .3], [5.4, 7.6]] : t === "anes" ? [[.5, .04, 1], [0, 14, 0], [5.4, 8.2]] : t === "cir" ? [[.15, .08, 1], [0, 10.7, 0], [5.4, 5.6]] : viewsOf(t).Frente;
