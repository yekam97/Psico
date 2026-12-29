"use client";

import { CARD, day, H3 } from "@/components/patient-file/shared";
import { decodeNote } from "@/lib/voice/parser";
import type { Note } from "./NotesPanel";

function Line({ name, unit, points }: { name: string; unit: string; points: { at: string; v: number }[] }) {
    const t = points.map((p) => +new Date(p.at)), lo = Math.min(...points.map((p) => p.v)), hi = Math.max(...points.map((p) => p.v)), pad = (hi - lo) * 0.2 || hi * 0.05 || 1;
    const x = (i: number) => points.length < 2 || t[t.length - 1] === t[0] ? 160 : 20 + ((t[i] - t[0]) / (t[t.length - 1] - t[0])) * 280, y = (v: number) => 100 - ((v - lo + pad) / (hi - lo + 2 * pad)) * 80;
    const text = (v: number) => `${String(v).replace(".", ",")} ${unit}`;
    return (
        <figure className="min-w-0">
            <figcaption className="font-semibold text-gray-900">{name}: {text(points[points.length - 1].v)}</figcaption>
            <svg viewBox="0 0 320 124" role="img" aria-label={`${name}: ${points.map((p) => `${text(p.v)} el ${day(p.at)}`).join(", ")}`} className="w-full h-auto">
                <polyline points={points.map((p, i) => `${x(i)},${y(p.v)}`).join(" ")} fill="none" stroke="var(--color-primary)" strokeWidth="2.5" />
                {points.map((p, i) => <g key={i}><circle cx={x(i)} cy={y(p.v)} r="4" fill="var(--color-primary)" />{(i === 0 || i === points.length - 1) && <text x={x(i)} y={y(p.v) - 9} textAnchor={points.length < 2 ? "middle" : i ? "end" : "start"} fontSize="13" className="fill-gray-900">{text(p.v)}</text>}</g>)}
                <text x="20" y="121" fontSize="12" className="fill-gray-700">{day(points[0].at)}</text>
                {points.length > 1 && <text x="300" y="121" textAnchor="end" fontSize="12" className="fill-gray-700">{day(points[points.length - 1].at)}</text>}
            </svg>
        </figure>
    );
}

/** Peso y talla a lo largo de las consultas. Muestra las medidas; no calcula percentiles. */
export default function GrowthChart({ notes }: { notes: Note[] }) {
    const all = [...notes].reverse().filter((n) => !n.voidedAt).flatMap((n) => decodeNote(n.content, "med").filter((f) => f.k === "vital").map((f) => ({ name: String(f.n), at: n.createdAt, v: parseFloat(String(f.v).replace(",", ".")) })));
    const of = (name: string) => all.filter((p) => p.name === name);
    const weight = of("Peso"), height = of("Talla");
    if (!weight.length && !height.length) return null;
    return (
        <section className={CARD}>
            <h3 className={H3}>Curva de crecimiento</h3>
            <div className="grid sm:grid-cols-2 gap-4">
                {weight.length > 0 && <Line name="Peso" unit="kg" points={weight} />}
                {height.length > 0 && <Line name="Talla" unit="cm" points={height} />}
            </div>
            <p className="text-sm text-gray-700">Son las medidas registradas aquí. No incluye percentiles.</p>
        </section>
    );
}
