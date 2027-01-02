// Formas orgánicas hechas con código: no hay modelos descargados.
import * as THREE from "three";

export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export interface Ring { y: number; cx?: number; cz?: number; rx: number; rz: number; p?: number }
/** Une anillos {y,cx,cz,rx,rz,p} en una superficie cerrada. */
export function loft(rings: Ring[], seg = 28, dir = 1) {
  const pos: number[] = [], idx: number[] = [], N = rings.length;
  for (const r of rings) for (let i = 0; i < seg; i++) {
    const a = i / seg * Math.PI * 2, p = 2 / (r.p || 2), c = Math.cos(a), s = Math.sin(a);
    pos.push((r.cx || 0) + Math.sign(c) * Math.abs(c) ** p * r.rx, r.y * dir, (r.cz || 0) + Math.sign(s) * Math.abs(s) ** p * r.rz);
  }
  const quad = (a: number, b: number, c: number, d: number) => idx.push(...(dir > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < seg; i++) { const k = (i + 1) % seg; quad(j * seg + i, j * seg + k, (j + 1) * seg + i, (j + 1) * seg + k); }
  for (const j of [0, N - 1]) {
    const r = rings[j], c = pos.length / 3; pos.push(r.cx || 0, r.y * dir, r.cz || 0);
    for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg; idx.push(...((j === 0) === (dir > 0) ? [c, a, b] : [c, b, a])); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export const mat = (color: number, o: THREE.MeshPhysicalMaterialParameters = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .45, ...o });
export const free = (o: THREE.Object3D) => o.traverse((x) => { const m = x as THREE.Mesh; m.geometry?.dispose(); for (const k of m.material ? [m.material].flat() : []) k.dispose(); });
