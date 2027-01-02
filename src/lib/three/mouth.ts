// Boca 3D: 32 dientes en numeración FDI, medidas promedio en milímetros.
import * as THREE from "three";
import { loft, smooth, mix, mat, free } from "./shapes";
import type { Finding, Surface } from "@/lib/voice/parser";
import type { Tag, View } from "./stage";

const SIZE: Record<"u" | "l", number[][]> = { // ancho, fondo, alto de la corona
  u: [[], [8.5, 7, 10.5], [6.6, 6, 9.2], [7.7, 8, 10.2], [7.1, 9, 8.6], [6.9, 9, 8.2], [10.2, 11, 7.6], [9.6, 11, 7.2], [8.6, 10, 6.6]],
  l: [[], [5.4, 6, 8.8], [6, 6.4, 9], [6.9, 7.6, 10.4], [7.1, 7.8, 8.5], [7.2, 8.3, 8], [11, 10.4, 7.6], [10.5, 10, 7.2], [10, 9.6, 6.8]]
};
export const isUp = (n: number) => n < 30, isLeft = (n: number) => n < 20 || n > 40; // lado que se ve a la izquierda = derecha del paciente
const dim = (n: number) => SIZE[isUp(n) ? "u" : "l"][n % 10], kind = (n: number) => ["", "inc", "inc", "can", "pre", "pre", "mol", "mol", "mol"][n % 10];
const row = (a: number, b: number) => [8, 7, 6, 5, 4, 3, 2, 1].map((i) => a * 10 + i).concat([1, 2, 3, 4, 5, 6, 7, 8].map((i) => b * 10 + i));
export const ROWS = [row(1, 2), row(4, 3)];
const rnd = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5; return (x - Math.floor(x)) * 2 - 1; };

interface Spot { n: number; s: number; w: number; x: number; z: number; T: number[]; N: number[]; ang: number }
interface State { f: Partial<Record<Surface, string>>; c?: string; m?: string; endo?: boolean; pend?: boolean }
interface Tooth { n: number; g: THREE.Group; body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>; roots: THREE.Group; canals: THREE.Group; extra: THREE.Group; halo: THREE.Mesh; home: THREE.Vector3; turn: number; p: Spot; dir: number; up: boolean; H: number; lift: number; liftNow: number; baseY: number; state: State; gone?: boolean; wired?: boolean; slot: THREE.Vector3; tag?: THREE.Object3D | null }

/* Arco */
function arch(list: number[], ratio: number) {
  const N = 900, P: { x: number; z: number; L: number }[] = []; let L = 0; const total = list.reduce((a, n) => a + dim(n)[0], 0) * .985;
  for (let i = 0; i <= N; i++) { const t = Math.PI * (1 - i / N), x = Math.cos(t), z = Math.sin(t) ** .92 * ratio; if (i) L += Math.hypot(x - P[i - 1].x, z - P[i - 1].z); P.push({ x, z, L }); }
  const k = total / L; P.forEach((p) => { p.x *= k; p.z *= k; p.L *= k; });
  const at = (s: number) => {
    const c = Math.min(total, Math.max(0, s)); let i = P.findIndex((p) => p.L >= c); if (i < 1) i = 1;
    const a = P[Math.max(0, i - 6)], b = P[Math.min(N, i + 6)], q = P[i], h = Math.hypot(b.x - a.x, b.z - a.z), T = [(b.x - a.x) / h, (b.z - a.z) / h], o = s - c;
    return { x: q.x + T[0] * o, z: q.z + T[1] * o, T, N: [-T[1], T[0]], ang: Math.atan2(-T[1], T[0]) };
  };
  let acc = 0; const spots: Spot[] = list.map((n) => { const w = dim(n)[0] * .985, s = acc + w / 2; acc += w; return { n, s, w, ...at(s) }; });
  return { at, spots, total };
}

/* Corona de un diente: paredes y cara de morder en una sola malla */
function crown(n: number) {
  const [W, D, H] = dim(n), K = kind(n), dir = isUp(n) ? -1 : 1, seg = 44, side = 20, cap = 9, pos: number[] = [], info: number[] = [], idx: number[] = [];
  const cusp = (x: number, z: number) => {
    const g = (a: number, b: number, s: number) => Math.exp(-(((x - a) ** 2 + (z - b) ** 2) / s));
    if (K === "mol") return 1.9 * (g(.48, .5, .13) + g(-.48, .5, .13) + g(.48, -.5, .13) + g(-.48, -.5, .13)) - 1.35 - .25 * Math.exp(-(x * x) / .006) - .25 * Math.exp(-(z * z) / .006);
    if (K === "pre") return 2.1 * (g(0, .5, .16) + .8 * g(0, -.5, .16)) - 1.45 - .3 * Math.exp(-(z * z) / .008);
    if (K === "can") return .7 - 2.5 * Math.abs(x) ** 1.25;
    return -.45 * x * x - .12 * Math.cos(x * 9);
  };
  const ex = 2 / ({ mol: 3.1, pre: 2.5, can: 2.2, inc: 2.6 } as Record<string, number>)[K];
  const ring = (t: number, s: number, isCap: boolean) => {
    const y = -1.2 + t * (H + 1.2), round = t > .78 ? 1 - .17 * ((t - .78) / .22) ** 2.4 : 1;
    const rx = W / 2 * mix(K === "inc" ? .7 : .76, .985, Math.sin(Math.min(1, t / .7) * Math.PI / 2)) * round;
    const thin = ({ mol: .8, pre: .74, can: .34, inc: .2 } as Record<string, number>)[K], rz = D / 2 * (K === "mol" || K === "pre" ? mix(.84, 1, smooth(0, .42, t)) * mix(1, thin, smooth(.5, 1, t)) : mix(.86, 1, smooth(0, .2, t)) * mix(1, thin, smooth(.18, 1, t) ** .85));
    const zc = K === "inc" || K === "can" ? D * .15 * smooth(.2, 1, t) - D * .05 : 0, w = smooth(.62, 1, t);
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), xn = Math.sign(c) * Math.abs(c) ** ex * s, zn = Math.sign(q) * Math.abs(q) ** ex * s;
      const groove = (K === "mol" ? .035 : 0) * Math.exp(-((xn / .16) ** 2)) * smooth(.35, .8, t) * (isCap ? 0 : 1);
      pos.push(xn * rx, (y + w * cusp(xn, zn) + (isCap ? (1 - s * s) * .12 : 0)) * dir, zc + zn * rz * (1 - groove)); info.push(xn, zn, t, isCap ? 1 : 0);
    }
  };
  for (let j = 0; j <= side; j++) ring(j / side, 1, false);
  for (let j = 1; j <= cap; j++) ring(1, Math.max(.001, 1 - j / cap), true);
  for (let j = 0; j < side + cap; j++) for (let i = 0; i < seg; i++) { const k = (i + 1) % seg, a = j * seg + i, b = j * seg + k, c = a + seg, d = b + seg; idx.push(...(dir > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c])); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); g.setIndex(idx); g.computeVertexNormals(); g.userData.info = info;
  return g;
}
interface Root { x: number; z: number; tx: number; tz: number; rx: number; rz: number; L: number }
function rootPaths(n: number): Root[] {
  const [W, D] = dim(n), K = kind(n), L = K === "can" ? 16 : K === "mol" ? 11.5 : 13;
  if (K !== "mol") return [{ x: 0, z: 0, tx: 0, tz: 0, rx: W * .35, rz: D * .4, L }];
  return isUp(n) ? [[.24, .22, .4, .3], [-.24, .22, -.42, .3], [0, -.22, 0, -.55]].map(([x, z, tx, tz]) => ({ x: x * W, z: z * D, tx: tx * W, tz: tz * D, rx: W * .2, rz: D * .2, L }))
    : [[.24, .34], [-.24, -.34]].map(([x, tx]) => ({ x: x * W, z: 0, tx: tx * W, tz: 0, rx: W * .19, rz: D * .33, L }));
}
const taper = (p: Root, k: number, dir: number, from = 0) => loft(Array.from({ length: 13 }, (_, i) => { const t = 1 - i / 12, e = Math.sqrt(Math.max(.004, 1 - t ** 2.6)); return { y: from - t * p.L * (k < 1 ? .96 : 1), cx: mix(p.x, p.tx, t), cz: mix(p.z, p.tz, t), rx: p.rx * e * k * (1 - .35 * t), rz: p.rz * e * k * (1 - .35 * t) }; }), 18, dir);

/* Implante: rosca, pilar, tornillo */
export function implantParts(L = 11, r = 2.1) {
  const metal = () => mat(0xaab6c0, { metalness: 1, roughness: .28 }), seg = 40, rows = 150, pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
    const t = j / rows, y = -t * L, a = i / seg * 2 * Math.PI, f = ((t * L / .95 - i / seg) % 1 + 1) % 1, tri = 1 - Math.abs(f - .45) / .55, end = smooth(1, .93, t), body = r * mix(1, .7, t ** 1.4);
    const R = (t < .1 ? r : body - .42 + .5 * tri * smooth(.1, .15, t) + .4 * smooth(.16, .1, t)) * end;
    pos.push(Math.cos(a) * R, y, Math.sin(a) * R);
    if (j < rows && i < seg) { const p = j * (seg + 1) + i, q = p + seg + 1; idx.push(p, p + 1, q, q, p + 1, q + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const fixture = new THREE.Mesh(g, metal()); fixture.material.side = THREE.DoubleSide;
  const abutment = new THREE.Mesh(loft([[-2.6, 1.1, 6], [0, 1.35, 6], [.02, r * .98], [1.1, 2.5], [1.5, 2.55], [1.7, 2.1], [5, 1.55], [5.2, 1.3]].map(([y, q, p]) => ({ y, rx: q, rz: q, p: p === 6 ? 5 : 2 })), 36), mat(0xd9b45f, { metalness: 1, roughness: .3 }));
  const s = new THREE.Group(), blue = mat(0x2f7fd0, { metalness: .8, roughness: .3 });
  s.add(new THREE.Mesh(loft([[-6, .5], [-1, .62], [-.98, .62], [2, .62], [2.02, 1.05], [3.3, 1.05], [3.32, .5], [2.7, .45]].map(([y, q], i) => ({ y, rx: q, rz: q, p: i > 5 ? 4 : 2 })), 24), blue));
  for (let i = 0; i < 9; i++) { const k = new THREE.Mesh(new THREE.TorusGeometry(.62, .1, 6, 22), blue); k.rotation.x = Math.PI / 2 + .1; k.position.y = -5.6 + i * .5; s.add(k); }
  return { fixture, abutment, screw: s };
}

const HUE: Record<string, number> = { caries: 0x3d1a10, resina: 0x3f9fe0, amalgama: 0x6f7c86, sellante: 0x45c9b0, fractura: 0x9c1414 };
const CERAMIC: Record<string, number> = { zirconio: 0xfffdf6, porcelana: 0xf4e6c8, "metal-porcelana": 0xe6cfae };

export class Mouth {
  root = new THREE.Group(); open = 1; clear = false; sel: number | null = null; build = 0;
  /** Avance de la simulación de ortodoncia: 1 = dientes alineados. */
  progress = 1; labOf: number | null = null;
  private teeth: Record<number, Tooth> = {}; private openNow = 1; private buildNow = 0; private jaws = [new THREE.Group(), new THREE.Group()]; private hinge = new THREE.Group(); private arches: ReturnType<typeof arch>[]; private gums: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>[] = [];
  private wire: (THREE.Mesh | null)[] = [null, null]; private lab = new THREE.Group(); private parts!: ReturnType<typeof implantParts> & { crown: THREE.Group };

  constructor() {
    this.hinge.position.set(0, 14, -14); this.jaws[1].position.set(0, -14, 14); this.hinge.add(this.jaws[1]);
    this.root.add(this.jaws[0], this.hinge);
    this.arches = [arch(ROWS[0], 1.62), arch(ROWS[1], 1.66)];
    this.arches.forEach((A, j) => {
      const up = !j, dir = up ? -1 : 1, G = this.jaws[j];
      const gum = new THREE.Mesh(this.gum(A, up), mat(0xd9707c, { roughness: .38, clearcoat: .55, clearcoatRoughness: .35, side: THREE.DoubleSide })); G.add(gum); this.gums.push(gum);
      for (const p of A.spots) {
        const n = p.n, H = dim(n)[2], g = new THREE.Group(), out = (up ? .9 : 0) + (kind(n) === "inc" || kind(n) === "can" ? (up ? .8 : 0) : 0);
        g.position.set(p.x + p.N[0] * out, -H * dir + (up && n % 10 < 4 ? -1.4 : 0), p.z + p.N[1] * out); g.rotation.y = p.ang;
        const body = new THREE.Mesh(crown(n), mat(0xffffff, { vertexColors: true, roughness: .22, clearcoat: .7, clearcoatRoughness: .2, sheen: .2 })); body.userData.n = n;
        const roots = new THREE.Group(), canals = new THREE.Group(), extra = new THREE.Group();
        for (const r of rootPaths(n)) { roots.add(new THREE.Mesh(taper(r, 1, dir, .3), mat(0xe8d5ac, { roughness: .6 }))); canals.add(new THREE.Mesh(taper(r, .3, dir, 2), new THREE.MeshBasicMaterial({ color: 0xff7a2f }))); }
        const halo = new THREE.Mesh(body.geometry, new THREE.MeshBasicMaterial({ color: 0x3fe0c2, side: THREE.BackSide })); halo.scale.set(1.09, 1.05, 1.09); halo.visible = false;
        g.add(body, roots, canals, extra, halo); G.add(g);
        this.teeth[n] = { n, g, body, roots, canals, extra, halo, baseY: 0, slot: new THREE.Vector3(), home: g.position.clone(), turn: p.ang, p, dir, up, H, lift: 0, liftNow: 0, state: { f: {} } };
      }
    });
    this.lab.visible = false; this.root.add(this.lab);
    this.paint([]);
  }
  private gum(A: ReturnType<typeof arch>, up: boolean) {
    const dir = up ? 1 : -1, M = 300, pos: number[] = [], idx: number[] = [], ext = 5, B = A.spots; let C = 0;
    for (let i = 0; i <= M; i++) {
      const s = -ext + (A.total + 2 * ext) * i / M, q = A.at(s), over = Math.max(0, -s, s - A.total) / ext, end = Math.sqrt(Math.max(0, 1 - over * over));
      let k = B.findIndex((b) => s < b.s + b.w / 2); if (k < 0) k = 15; const b = B[k], nb = B[Math.min(15, Math.max(0, k + (s > b.s ? 1 : -1)))], f = Math.min(1, Math.abs(s - b.s) / (b.w / 2)), w = f * f * .5;
      const of = (n: number) => { const q = n % 10, [, d, h] = dim(n), fr = q < 4 ? 1 : 0; return [h - (up && fr ? 1.2 : 0), d / 2, .5 + .5 * fr, up ? .9 + .5 * fr : 0]; }, P1 = of(b.n), P2 = of(nb.n);
      const [H, D, front, out] = P1.map((v, x) => mix(v, P2[x], w)), pap = f ** 2.3 * 3 * front, bulge = (1 - f * f) * .9 - .35, e = H - pap - .2, base = 20.5;
      const S = [[D * .4, base + 1.6], [D + 1.4, base + 1.1], [D + 2.6, base - 1], [D + 2.6 + bulge * .3, 18.2], [D + 2.3 + bulge * .8, e + 7 + pap * .6], [D + 1.7 + bulge, e + 4], [D + 1.25 + bulge * .7, e + 1.9], [D + .75, e + .55], [D + .1, e], [D - 1.6, e + .4], [0, e + 1], [-D + 1.6, e + .4], [-D - .1, e], [-D - .7, e + .6], [-D - 1.2, e + 2], [-D - 1.6, e + 4], [-D - 2.1, e + 7 + pap * .6], [-D - 2.4, 18.2], [-D - 2.3, base - 1], [-D - 1.4, base + 1.1], [-D * .4, base + 1.6]];
      C = S.length; const mid = 15;
      for (const [o, y] of S) { const oo = o * end + out, yy = mix(mid, y, .25 + .75 * end); pos.push(q.x + q.N[0] * oo, yy * dir, q.z + q.N[1] * oo); }
    }
    for (let i = 0; i < M; i++) for (let j = 0; j < C; j++) { const k = (j + 1) % C, a = i * C + j, b = i * C + k, c = a + C, d = b + C; idx.push(...(up ? [a, b, c, b, d, c] : [a, c, b, b, c, d])); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  /** Pinta cada diente según sus hallazgos, en orden. */
  paint(findings: Finding[]) {
    const S: Record<number, State> = {};
    for (const f of findings) { if (f.k !== "tooth" || !f.c) continue; const n = Number(f.n); if (f.c === "sano") { S[n] = { f: {}, pend: f.pend }; continue; } const t = S[n] ||= { f: {} }; if (f.pend) t.pend = true; const c = f.c; if (f.s?.length && !["corona", "implante", "endodoncia", "ausente", "extracción"].includes(c)) f.s.forEach((q) => { t.f[q] = c; }); else if (c === "endodoncia") t.endo = true; else { t.c = c; t.m = f.m; } }
    const c = new THREE.Color(), q = new THREE.Color();
    for (const T of Object.values(this.teeth)) {
      const s = T.state = S[T.n] || { f: {} }, info = T.body.geometry.userData.info as number[], col = T.body.geometry.attributes.color as THREE.BufferAttribute, left = isLeft(T.n), inc = T.n % 10 < 4;
      const whole: Record<string, string> = ["caries", "resina", "amalgama", "sellante"].includes(s.c || "") ? { O: s.c!, ...s.f } : s.f, isCrown = s.c === "corona" || s.c === "implante";
      for (let i = 0; i < col.count; i++) {
        const xn = info[i * 4], zn = info[i * 4 + 1], t = info[i * 4 + 2], cap = info[i * 4 + 3];
        if (isCrown) c.set(CERAMIC[s.m || ""] || CERAMIC.porcelana); else { c.set(0xe2c993).lerp(q.set(0xf8f0dc), smooth(0, .55, t)); if (inc) c.lerp(q.set(0xdfe9ee), smooth(.8, 1, t) * .3); else if (cap) c.lerp(q.set(0xd3b98a), .32 * Math.exp(-(zn * zn) / .015) + .2 * Math.exp(-(xn * xn) / .015)); }
        const jag = .16 * Math.sin(xn * 11 + T.n) * Math.cos(zn * 9 + t * 13);
        for (const [f, k] of Object.entries(whole)) {
          let d = 9; const sgn = f === "M" ? (left ? 1 : -1) : f === "D" ? (left ? -1 : 1) : f === "V" ? 1 : -1;
          if (f === "O") d = inc ? (cap ? 0 : (1 - t) / .16) : cap ? Math.hypot(xn / .8, zn / .55) : 9;
          else if (f === "M" || f === "D") { if (xn * sgn > .3) d = Math.hypot(zn / .75, (t - .66) / .27); } else if (zn * sgn > .3) d = Math.hypot(xn / .62, (t - .48) / .26);
          const m = 1 - smooth(.72, .98, d + jag); if (m > 0) c.lerp(q.set(HUE[k] || 0x34b8a0), m); if (k === "caries") { const e = Math.max(0, 1 - Math.abs(d + jag - 1) / .16); if (e > 0) c.lerp(q.set(0xe4483f), e * .9); }
        }
        if (s.c === "fractura") { const z = Math.abs(t - .55 - .12 * Math.asin(Math.sin(xn * 9)) - xn * .2); if (z < .05) c.set(HUE.fractura); }
        col.setXYZ(i, c.r, c.g, c.b);
      }
      col.needsUpdate = true;
      const m = T.body.material; m.transparent = s.c === "extracción"; m.opacity = s.c === "extracción" ? .72 : 1; m.emissive.set(s.c === "extracción" ? 0xb02020 : 0); m.emissiveIntensity = .45; m.roughness = isCrown ? .1 : .22;
      T.lift = s.c === "extracción" ? 5 : 0; free(T.extra); T.extra.clear(); T.tag = null;
      const gone = s.c === "ausente"; T.body.visible = !gone; T.gone = gone;
      if (isCrown) { const [W, D] = dim(T.n), ring = new THREE.Mesh(loft([.1, .25, .8, .95].map((y, i) => ({ y, rx: W * (i % 3 ? .44 : .41), rz: D * (i % 3 ? .485 : .45), p: 2.6 })), 36, T.dir), mat(0xe0b44c, { metalness: .9, roughness: .25 })); T.extra.add(ring); }
      if (s.c === "implante") { const p = implantParts(), h = new THREE.Group(); h.add(p.fixture, p.abutment); if (T.up) h.rotation.z = Math.PI; T.extra.add(h); }
      if (s.c?.startsWith("bracket") || s.c === "banda") {
        const [W, D] = dim(T.n), fell = s.c === "bracket caído", steel = mat(fell ? 0xe4483f : 0xb9c6d0, { metalness: fell ? .2 : 1, roughness: .25 }), b = new THREE.Group(), y = T.H * .5 * T.dir;
        if (s.c === "banda") b.add(new THREE.Mesh(loft([.25, .28, .62, .65].map((t, i) => ({ y: T.H * t, rx: W * (i % 3 ? .53 : .49), rz: D * (i % 3 ? .54 : .49), p: 3 })), 40, T.dir), steel));
        const z = D / 2 * (T.n % 10 < 4 ? .84 : 1.02) + .2; for (const k of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(3, 1.05, 1.3), steel); w.position.set(0, y + k * .95, z); b.add(w); } const pad = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.4, .5), steel); pad.position.set(0, y, z - .45); b.add(pad);
        if (fell) { b.position.set(1.6, -3 * T.dir, 1.8); b.rotation.z = .6; } T.extra.add(b); T.slot = new THREE.Vector3(0, y, z + .3);
      }
      T.wired = s.c === "bracket" || s.c === "banda";
    }
    this.settle(); this.see();
  }
  settle() { // apiñamiento de muestra que se corrige con el avance del tratamiento
    const k = 1 - this.progress;
    for (const T of Object.values(this.teeth)) { const f = T.n % 10 < 6 ? k : 0; T.g.rotation.y = T.turn + rnd(T.n) * .42 * f; T.g.position.set(T.home.x + T.p.N[0] * rnd(T.n + 9) * 2 * f, T.home.y + rnd(T.n + 5) * 1.1 * f, T.home.z + T.p.N[1] * rnd(T.n + 9) * 2 * f); T.baseY = T.g.position.y; }
    [0, 1].forEach((j) => {
      const old = this.wire[j]; if (old) { free(old); old.removeFromParent(); this.wire[j] = null; }
      const pts = ROWS[j].map((n) => this.teeth[n]).filter((T) => T.wired && !T.gone).map((T) => { T.g.updateMatrix(); return T.slot.clone().applyMatrix4(T.g.matrix); });
      if (pts.length > 1) { const w = this.wire[j] = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "centripetal"), pts.length * 12, .32, 8), mat(0xdfe7ec, { metalness: 1, roughness: .2 })); this.jaws[j].add(w); }
    });
  }
  see() {
    const labMode = this.lab.visible; this.jaws[0].visible = this.jaws[1].visible = !labMode;
    for (const g of this.gums) { const m = g.material; m.transparent = this.clear; m.opacity = this.clear ? .2 : 1; m.depthWrite = !this.clear; m.side = this.clear ? THREE.FrontSide : THREE.DoubleSide; m.needsUpdate = true; }
    for (const T of Object.values(this.teeth)) { T.halo.visible = T.n === this.sel && !T.gone; T.roots.visible = this.clear && !T.gone && T.state.c !== "implante"; T.canals.visible = this.clear && !!T.state.endo && !T.gone; for (const r of T.roots.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>[]) { const on = !!T.state.endo; r.material.transparent = on; r.material.opacity = on ? .45 : 1; r.material.depthWrite = !on; r.material.needsUpdate = true; } }
  }
  showLab(n: number | null) { // implante por piezas
    this.labOf = n; free(this.lab); this.lab.clear(); this.lab.visible = !!n; this.see(); if (!n) return;
    const p = implantParts(), src = this.teeth[n], top = new THREE.Mesh(src.body.geometry.clone(), src.body.material.clone()), h = new THREE.Group(); top.material.color.set(0xffffff); top.material.emissive.set(0); top.material.transparent = false; top.material.opacity = 1;
    h.add(top); if (src.up) h.rotation.z = Math.PI; const holder = new THREE.Group(); holder.add(h);
    this.lab.add(p.fixture, p.abutment, p.screw, holder); this.parts = { ...p, crown: holder }; this.build = 0; this.buildNow = 0; this.arrange(0);
  }
  private arrange(a: number) {
    const P = this.parts, k = (x: number, y: number) => 1 - smooth(x, y, a); P.fixture.position.y = -4; P.abutment.position.y = -4 + 5 * k(0, .3); P.screw.position.y = -4 + 1 + 11.5 * k(.3, .7); P.screw.rotation.y = 26 * k(.3, .7); P.crown.position.y = -3 + 19 * k(.72, 1);
  }
  /** Devuelve true mientras algo se mueva, para no dibujar de más. */
  tick(dt: number, still: boolean) {
    let busy = false; const go = (a: number, b: number, v: number) => { if (a === b) return b; busy = true; return still ? b : a + Math.sign(b - a) * Math.min(Math.abs(b - a), dt * v); };
    this.openNow = go(this.openNow, this.open, 1.6); this.hinge.rotation.x = .03 + .36 * smooth(0, 1, this.openNow); this.jaws[0].rotation.x = -.05 * this.openNow;
    for (const T of Object.values(this.teeth)) { T.liftNow = go(T.liftNow, T.lift, 9); T.g.position.y = T.baseY + T.liftNow * T.dir; }
    if (this.lab.visible) { this.buildNow = go(this.buildNow, this.build, .28); this.arrange(this.buildNow); if (!still) { this.lab.rotation.y += dt * .25; busy = true; } } else this.lab.rotation.y = 0;
    return busy;
  }
  /** Hacia dónde mirar para ver un diente. */
  focus(n: number): View {
    const T = this.teeth[n], N = new THREE.Vector3(Math.sin(T.turn), 0, Math.cos(T.turn)), c = new THREE.Vector3(0, T.H * .4 * T.dir, 0); const r = this.hinge.rotation.x, a = this.jaws[0].rotation.x; this.hinge.rotation.x = .03 + .36 * this.open; this.jaws[0].rotation.x = -.05 * this.open; this.root.updateMatrixWorld(true); T.g.localToWorld(c); this.hinge.rotation.x = r; this.jaws[0].rotation.x = a;
    const front = n % 10 < 4, d = N.multiplyScalar(1); d.y = this.open ? T.dir * (front ? .3 : .75) : 0; if (!front) d.z += .55; return [d.toArray(), c.toArray(), [46, 40]];
  }
  hit(hit: THREE.Intersection): { n: number; face: Surface } { const n = hit.object.userData.n as number; return { n, face: this.face(n, hit.face!.a) }; }
  private face(n: number, v: number): Surface { const T = this.teeth[n], i = v * 4, I = T.body.geometry.userData.info as number[], left = isLeft(T.n); if (I[i + 3] || I[i + 2] > .93) return "O"; return Math.abs(I[i]) > Math.abs(I[i + 1]) ? ((I[i] > 0) === left ? "M" : "D") : I[i + 1] > 0 ? "V" : "L"; }
  targets(): THREE.Object3D[] { return this.lab.visible ? [] : Object.values(this.teeth).filter((T) => !T.gone).map((T) => T.body); }
  tags(): Tag[] {
    if (this.lab.visible) return ([["Corona", "crown", 4], ["Tornillo", "screw", 3], ["Pilar", "abutment", 2], ["Implante", "fixture", -6]] as [string, keyof typeof this.parts, number][]).filter(([t]) => !this.build || /Cor|Imp/.test(t)).map(([text, k, y]) => ({ text, obj: this.parts[k], off: new THREE.Vector3(8, y, 0) }));
    return Object.values(this.teeth).filter((T) => T.n === this.sel || (T.state.c && T.state.c !== "bracket") || T.state.endo || Object.keys(T.state.f).length).map((T) => { const o = new THREE.Object3D(); const D = dim(T.n)[1]; o.position.set(0, T.H * .55 * T.dir, D * .5 + 7); T.tag?.removeFromParent(); T.tag = o; T.g.add(o); return { text: String(T.n), obj: o, kind: T.state.pend ? "pend" : T.n === this.sel ? "on" : "", when: () => this.jaws[T.up ? 0 : 1].visible }; });
  }
}

/** Vistas con nombre: dirección, centro y espacio que debe caber. */
export const VIEWS: Record<string, View> = {
  Frente: [[0, .08, 1], [0, -7, 4], [92, 80]], "Lado derecho": [[-1, .05, .45], [0, -7, 2], [80, 78]], "Lado izquierdo": [[1, .05, .45], [0, -7, 2], [80, 78]],
  Arriba: [[0, -1, .18], [0, 4, 6], [82, 74]], Abajo: [[0, .92, .5], [0, -16, 10], [82, 72]], Implante: [[.35, .22, 1], [2, 2, 0], [34, 46]]
};
