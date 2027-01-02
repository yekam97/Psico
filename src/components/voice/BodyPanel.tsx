"use client";

import { useState } from "react";
import { day } from "@/components/patient-file/shared";
import { ago, type BodyFacts, type BodyType, LIES, ROMAN } from "@/lib/voice/body";
import { describe, type Finding, MARKS, REGIONS, VITAL_NAMES } from "@/lib/voice/parser";

const CHIP = "min-h-11 px-4 rounded-xl text-sm font-medium first-letter:uppercase";
const tone = (on: boolean) => on ? "bg-primary text-white" : "bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200";
const FIELD = "min-h-11 rounded-xl px-3 text-base bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100";
const H = "font-semibold text-gray-900 dark:text-gray-100";
const SMALL = "text-sm text-gray-700 dark:text-gray-300";

export interface Zone { z: string; d: string }
const ONE = ["cabeza", "cuello", "pecho", "abdomen", "espalda"], TWO = ["hombro", "codo", "muneca", "mano", "cadera", "rodilla", "tobillo", "pie"];
const key = (x: Zone) => `${x.z}|${x.d}`;
const zoneName = (x: Zone) => { const t = describe({ k: "pain", ...x }).replace("Dolor en ", ""); return t[0].toUpperCase() + t.slice(1); };
const PARTS: Zone[] = [...ONE.map((z) => ({ z, d: "" })), ...TWO.flatMap((z) => [{ z, d: "D" }, { z, d: "I" }])];
const ABDOMEN: Zone[] = REGIONS.map((z) => ({ z, d: "" }));

/** Fecha de un dato que viene de otra consulta. */
const Old = ({ f }: { f: Finding }) => { const a = ago(f); return f.pend ? <span className={SMALL}> (por confirmar)</span> : a ? <span className={SMALL}> ({a})</span> : null; };

export default function BodyPanel({ type, facts, zone, onZone, put }: {
    type: BodyType; facts: BodyFacts; zone: Zone | null; onZone: (z: Zone | null) => void;
    /** Agrega a «Por confirmar»; `swap` reemplaza lo pendiente del mismo tipo. */
    put: (f: Finding, swap?: boolean) => void;
}) {
    const [weeks, setWeeks] = useState("");
    const [days, setDays] = useState("0");
    const [fast, setFast] = useState("");
    const { vitals, anes, lie, preg, pains, marks } = facts;
    const inAbdomen = !!zone && REGIONS.includes(zone.z), places = type === "cir" ? [...ABDOMEN, ...PARTS] : [...PARTS, ...ABDOMEN];
    const shown = VITAL_NAMES.filter((n) => vitals[n]);
    return (
        <div className="space-y-5">
            {type === "gine" && (
                <div className="space-y-3">
                    <p className={`${H} text-lg`}>{preg ? preg.over ? "Embarazo por actualizar" : <>Semana {preg.weeks}{preg.days > 0 && ` y ${preg.days} ${preg.days === 1 ? "día" : "días"}`}{preg.said.pend && <Old f={preg.said} />}</> : facts.ended ? "Embarazo finalizado" : "Sin embarazo registrado"}</p>
                    {preg && (preg.over
                        ? <p className={SMALL}>La última nota decía semana {preg.said.v}, el {day(preg.said.at!)}. Ya pasó la semana 42. Anota cómo sigue.</p>
                        : <p className={SMALL}>{preg.moved && `Calculado desde la nota del ${day(preg.said.at!)}, que decía semana ${preg.said.v}. `}Cumple 40 semanas el {day(`${preg.due}T12:00:00-05:00`)}.</p>)}
                    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); const w = Number(weeks), d = Number(days); if (w >= 4 && w <= 42) { put({ k: "preg", v: w, n: d }, true); setWeeks(""); setDays("0"); } }}>
                        <label className={`${SMALL} grid gap-1`}>Semanas<input required type="number" inputMode="numeric" min={4} max={42} value={weeks} onChange={(e) => setWeeks(e.target.value)} className={`${FIELD} w-24`} /></label>
                        <label className={`${SMALL} grid gap-1`}>Días<select value={days} onChange={(e) => setDays(e.target.value)} className={`${FIELD} w-20`}>{[0, 1, 2, 3, 4, 5, 6].map((d) => <option key={d}>{d}</option>)}</select></label>
                        <button type="submit" className={`${CHIP} ${tone(true)}`}>Anotar semanas</button>
                        {preg && <button type="button" onClick={() => put({ k: "preg", v: null }, true)} className={`${CHIP} ${tone(false)}`}>Embarazo finalizado</button>}
                    </form>
                    {preg && !preg.over && (
                        <div className="flex flex-wrap gap-2" role="group" aria-label="Posición del bebé">
                            <span className={`basis-full ${SMALL}`}>Posición del bebé{lie && <>: {lie.v}<Old f={lie} /></>}</span>
                            {LIES.map((v) => <button key={v} type="button" aria-pressed={lie?.v === v} onClick={() => put({ k: "lie", v }, true)} className={`${CHIP} ${tone(lie?.v === v)}`}>{v}</button>)}
                        </div>
                    )}
                    <p className={SMALL}>El bebé es un dibujo esquemático, no una ecografía.</p>
                </div>
            )}
            {type === "anes" && (
                <div className="space-y-3">
                    {([["Mallampati", 4], ["ASA", 6]] as const).map(([n, max]) => (
                        <div key={n} className="flex flex-wrap gap-2" role="group" aria-label={n}>
                            <span className={`basis-full ${H}`}>{n}{anes[n] && <>: {anes[n].v}<Old f={anes[n]} /></>}</span>
                            {ROMAN.slice(0, max).map((r) => { const on = String(anes[n]?.v ?? "").split(" ")[0] === r; return <button key={r} type="button" aria-pressed={on} onClick={() => put({ k: "anes", n, v: r }, true)} className={`${CHIP} ${tone(on)}`}>{r}</button>; })}
                        </div>
                    ))}
                    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); const h = Number(fast); if (fast && h >= 0 && h <= 72) { put({ k: "anes", n: "Ayuno", v: `${h} ${h === 1 ? "hora" : "horas"}` }, true); setFast(""); } }}>
                        <label className={`${SMALL} grid gap-1`}><span>Ayuno en horas{anes.Ayuno && <>: {anes.Ayuno.v}<Old f={anes.Ayuno} /></>}</span><input required type="number" inputMode="numeric" min={0} max={72} value={fast} onChange={(e) => setFast(e.target.value)} className={`${FIELD} w-28`} /></label>
                        <button type="submit" className={`${CHIP} ${tone(true)}`}>Anotar ayuno</button>
                    </form>
                </div>
            )}
            <div className="space-y-3">
                <label className={`${H} grid gap-1`}>Marcar una zona
                    <select value={zone ? key(zone) : ""} onChange={(e) => onZone(places.find((p) => key(p) === e.target.value) ?? null)} className={`${FIELD} font-normal`}>
                        <option value="">Elige una zona o tócala en el dibujo</option>
                        {places.map((p) => <option key={key(p)} value={key(p)}>{zoneName(p)}</option>)}
                    </select>
                </label>
                {zone && type === "cir" && inAbdomen && (
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Marca quirúrgica">
                        {MARKS.map((x) => <button key={x} type="button" onClick={() => { put({ k: "mark", x, z: zone.z }); onZone(null); }} className={`${CHIP} ${tone(false)}`}>{x}</button>)}
                    </div>
                )}
                {zone && (
                    <div role="group" aria-label={`Dolor en ${zoneName(zone)}`}>
                        <p className={SMALL}>Dolor, de 0 a 10</p>
                        <div className="mt-1 grid grid-cols-6 sm:grid-cols-11 gap-1">
                            {Array.from({ length: 11 }, (_, v) => <button key={v} type="button" onClick={() => { put({ k: "pain", ...zone, v }); onZone(null); }} className={`min-h-11 rounded-lg text-sm font-medium ${tone(false)}`}>{v}</button>)}
                        </div>
                    </div>
                )}
            </div>
            {pains.length + marks.length > 0 && (
                <div>
                    <p className={H}>En el dibujo</p>
                    <ul className="divide-y divide-gray-200 dark:divide-gray-800 text-gray-800 dark:text-gray-200">
                        {[...marks, ...pains].map((f) => (
                            <li key={describe(f)} className="flex flex-wrap items-center justify-between gap-x-3">
                                <span className="py-2 min-w-0">{describe(f)}<Old f={f} /></span>
                                {!f.pend && <button type="button" onClick={() => put(f.k === "mark" ? { k: "mark", x: f.x, z: f.z, off: true } : { k: "pain", z: f.z, d: f.d, v: 0 })} aria-label={`Ya no está: ${describe(f)}`} className="min-h-11 text-sm font-semibold text-primary dark:text-primary-light">{f.k === "mark" ? "Ya no está" : "Ya no duele"}</button>}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {shown.length > 0 && (
                <div>
                    <p className={H}>Signos vitales</p>
                    <dl className="mt-1 grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {shown.map((n) => <div key={n} className="min-w-0"><dt className={SMALL}>{n}</dt><dd className="text-lg font-semibold text-gray-900 dark:text-gray-100">{vitals[n].v}<span className="font-normal"><Old f={vitals[n]} /></span></dd></div>)}
                    </dl>
                </div>
            )}
        </div>
    );
}
