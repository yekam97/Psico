// Cuerpos blandos: formas simples unidas suavemente y convertidas en una malla.
import * as THREE from "three";
import { mix } from "./shapes";

/** Distancia de un punto a una forma; negativa por dentro. */
export type Field = (x: number, y: number, z: number) => number;
type P3 = [number, number, number];

export const ball = (x: number, y: number, z: number, rx: number, ry = rx, rz = rx): Field => (px, py, pz) => {
  const a = (px - x) / rx, b = (py - y) / ry, c = (pz - z) / rz, k = Math.hypot(a, b, c), g = Math.hypot(a / rx, b / ry, c / rz);
  return g < 1e-6 ? -Math.min(rx, ry, rz) : k * (k - 1) / g;
};
export const limb = (a: P3, b: P3, r1: number, r2: number): Field => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], L = bx * bx + by * by + bz * bz;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2], h = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / L));
    return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (r1 + (r2 - r1) * h);
  };
};
export const blend = (list: Field[], k: number): Field => (x, y, z) => {
  let d = 1e3;
  for (const f of list) { const e = f(x, y, z), h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * .25; }
  return d;
};
export const mirrored = (f: Field): Field => (x, y, z) => f(Math.abs(x), y, z);

/** Superficie de un volumen (surface nets). `box` = [minX,minY,minZ,maxX,maxY,maxZ]. */
export function skin(f: Field, box: number[], step: number) {
  const n = [0, 1, 2].map((i) => Math.ceil((box[i + 3] - box[i]) / step) + 1), [nx, ny, nz] = n;
  const V = new Float32Array(nx * ny * nz), at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) V[at(i, j, k)] = f(box[0] + i * step, box[1] + j * step, box[2] + k * step);
  const id = new Int32Array(V.length).fill(-1), pos: number[] = [], idx: number[] = [], nor: number[] = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v: number[] = []; let m = 0;
    for (let c = 0; c < 8; c++) { v[c] = V[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; if (v[c] < 0) m |= 1 << c; }
    if (!m || m === 255) continue;
    let x = 0, y = 0, z = 0, q = 0;
    for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); x += mix(a & 1, b & 1, t); y += mix(a >> 1 & 1, b >> 1 & 1, t); z += mix(a >> 2, b >> 2, t); q++; }
    const X = box[0] + (i + x / q) * step, Y = box[1] + (j + y / q) * step, Z = box[2] + (k + z / q) * step, e = step * .5;
    id[at(i, j, k)] = pos.length / 3; pos.push(X, Y, Z);
    const g = new THREE.Vector3(f(X + e, Y, Z) - f(X - e, Y, Z), f(X, Y + e, Z) - f(X, Y - e, Z), f(X, Y, Z + e) - f(X, Y, Z - e)).normalize(); nor.push(g.x, g.y, g.z);
  }
  const face = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; idx.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d])); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = V[at(i, j, k)] < 0;
    if (s !== V[at(i + 1, j, k)] < 0) face(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== V[at(i, j + 1, k)] < 0) face(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== V[at(i, j, k + 1)] < 0) face(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}

/** Piel translúcida: el borde se ve más que el centro, como en un estudio por imagen. */
export const glassSkin = (color: number, low = .1, high = .85) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { c: { value: new THREE.Color(color) }, lo: { value: low }, hi: { value: high } },
  vertexShader: "varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}",
  fragmentShader: "uniform vec3 c;uniform float lo,hi;varying vec3 n,v;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),1.8);gl_FragColor=vec4(c*(.75+f*.6),mix(lo,hi,f));}"
});
