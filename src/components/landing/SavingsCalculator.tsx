"use client";

import { useState } from "react";

const FIELDS = [
    { k: "visits", label: "Consultas por semana", max: 200 },
    { k: "before", label: "Minutos de papeleo por consulta hoy", max: 60 },
    { k: "after", label: "Minutos que tardarías dictando", max: 60 },
] as const;

/** El ahorro sale de los datos del visitante; no afirma un resultado medido. */
export default function SavingsCalculator() {
    const [v, setV] = useState({ visits: "40", before: "10", after: "6" });
    const n = (k: keyof typeof v, max: number) => Math.min(max, Math.max(0, Number(v[k]) || 0));
    const visits = n("visits", 200), before = n("before", 60), after = n("after", 60);
    const saved = Math.max(0, visits * (before - after)), percent = before ? Math.max(0, Math.round((1 - after / before) * 100)) : 0;
    const time = saved >= 60 ? `${Math.floor(saved / 60)} h${saved % 60 ? ` ${saved % 60} min` : ""}` : `${saved} min`;
    return (
        <div className="grid gap-8 md:grid-cols-2 items-center">
            <div className="space-y-4">
                {FIELDS.map((f) => (
                    <label key={f.k} className="flex items-center justify-between gap-4 text-gray-800">
                        <span>{f.label}</span>
                        <input id={`calc-${f.k}`} type="number" inputMode="numeric" min={0} max={f.max} value={v[f.k]} onChange={(e) => setV((x) => ({ ...x, [f.k]: e.target.value }))}
                            className="w-24 shrink-0 min-h-12 rounded-xl border border-gray-300 bg-white px-3 text-center text-lg font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-primary" />
                    </label>
                ))}
            </div>
            <div aria-live="polite" className="rounded-3xl bg-primary p-8 text-center text-white">
                <p className="text-5xl font-semibold">{time}</p>
                <p className="mt-2 text-lg">menos de papeleo a la semana ({percent}%)</p>
                <p className="mt-3 text-sm text-white/90">Los valores iniciales son un ejemplo. Cambia los números por los tuyos.</p>
            </div>
        </div>
    );
}
