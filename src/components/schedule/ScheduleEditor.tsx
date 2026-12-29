"use client";

import { useState } from "react";
import axios from "axios";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { CARD, errorText, FIELD, H3, LABEL, Loading, PRIMARY, SECONDARY, useApi } from "@/components/patient-file/shared";
import { clinicToday } from "@/lib/timezone";

interface Block { day: number; start: string; end: string }
interface Schedule { minutes: number; blocks: Block[]; timeOff: { start: string; end: string }[] }
const DAYS: [number, string][] = [[1, "Lunes"], [2, "Martes"], [3, "Miércoles"], [4, "Jueves"], [5, "Viernes"], [6, "Sábado"], [0, "Domingo"]];
const TIME = "min-h-11 w-full min-w-0 px-2 rounded-xl bg-gray-50 border border-gray-300 text-base text-gray-900";

function Editor({ url, initial, onSaved }: { url: string; initial: Schedule; onSaved?: () => void }) {
    const [v, setV] = useState(initial);
    const [busy, setBusy] = useState(false);
    const [dirty, setDirty] = useState(false);
    const change = (next: Partial<Schedule>) => { setV({ ...v, ...next }); setDirty(true); };
    const setBlock = (b: Block, next: Partial<Block>) => change({ blocks: v.blocks.map((x) => x === b ? { ...x, ...next } : x) });
    const add = (day: number) => {
        const last = v.blocks.filter((b) => b.day === day).at(-1);
        change({ blocks: [...v.blocks, last ? { day, start: last.end < "14:00" ? "14:00" : last.end, end: last.end < "18:00" ? "18:00" : "21:00" } : { day, start: "08:00", end: "17:00" }] });
    };
    const monday = v.blocks.filter((b) => b.day === 1);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault(); setBusy(true);
        try {
            const { data } = await axios.put(url, v);
            toast.success("Horario guardado"); setDirty(false);
            if (data.inside) toast.warning(`Quedan ${data.inside} ${data.inside === 1 ? "cita" : "citas"} en los días bloqueados. Muévelas o cancélalas desde la agenda.`, { duration: 12000 });
            onSaved?.();
        } catch (err) { toast.error(errorText(err)); }
        setBusy(false);
    };
    return (
        <form onSubmit={submit} className="space-y-5">
            <section className={CARD}>
                <h3 className={H3}>Días y horas de atención</h3>
                <ul className="divide-y divide-gray-200">
                    {DAYS.map(([day, name]) => {
                        const blocks = v.blocks.filter((b) => b.day === day), on = blocks.length > 0;
                        return (
                            <li key={day} className="py-3 sm:flex sm:gap-4">
                                <button type="button" role="switch" aria-checked={on} aria-label={`Atender el ${name.toLowerCase()}`} onClick={() => on ? change({ blocks: v.blocks.filter((b) => b.day !== day) }) : add(day)}
                                    className="min-h-11 sm:w-40 shrink-0 flex items-center gap-3 font-medium text-gray-900">
                                    <span className={`w-11 h-6 rounded-full p-0.5 transition-colors ${on ? "bg-primary" : "bg-gray-400"}`}><span className={`block w-5 h-5 rounded-full bg-[#fff] transition-transform ${on ? "translate-x-5" : ""}`} /></span>{name}
                                </button>
                                {on ? (
                                    <div className="grow min-w-0 space-y-2">
                                        {blocks.map((b, i) => (
                                            <div key={i} className="flex items-center gap-2">
                                                <input required type="time" aria-label={`${name}, jornada ${i + 1}, desde`} value={b.start} onChange={(e) => setBlock(b, { start: e.target.value })} className={TIME} />
                                                <span className="text-sm text-gray-700">a</span>
                                                <input required type="time" aria-label={`${name}, jornada ${i + 1}, hasta`} value={b.end} onChange={(e) => setBlock(b, { end: e.target.value })} className={TIME} />
                                                <button type="button" aria-label={`Quitar jornada ${i + 1} del ${name.toLowerCase()}`} onClick={() => change({ blocks: v.blocks.filter((x) => x !== b) })} className="w-11 h-11 shrink-0 flex items-center justify-center text-gray-700"><X size={18} /></button>
                                            </div>
                                        ))}
                                        {blocks.some((b) => b.end <= b.start) && <p role="alert" className="text-sm font-medium text-red-700">La hora final debe ser después de la inicial.</p>}
                                        <button type="button" onClick={() => add(day)} className="min-h-11 inline-flex items-center gap-1 text-sm font-semibold text-primary"><Plus size={16} />Agregar otra jornada</button>
                                    </div>
                                ) : <p className="min-h-11 flex items-center text-sm text-gray-600">No atiende</p>}
                            </li>
                        );
                    })}
                </ul>
                {monday.length > 0 && <button type="button" onClick={() => change({ blocks: [...v.blocks.filter((b) => b.day < 1 || b.day > 5), ...[1, 2, 3, 4, 5].flatMap((day) => monday.map((b) => ({ ...b, day })))] })} className={SECONDARY}>Copiar el lunes de martes a viernes</button>}
                <label className={`${LABEL} max-w-60`}>Duración de cada cita
                    <select value={v.minutes} onChange={(e) => change({ minutes: Number(e.target.value) })} className={FIELD}>{[...new Set([15, 20, 30, 40, 45, 50, 60, 90, 120, v.minutes])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m} minutos</option>)}</select>
                </label>
            </section>
            <section className={CARD}>
                <h3 className={H3}>Vacaciones y días bloqueados</h3>
                {v.timeOff.length === 0 && <p className="text-sm">No hay días bloqueados.</p>}
                {v.timeOff.map((o, i) => (
                    <div key={i} className="flex items-end gap-2">
                        <label className={`${LABEL} grow min-w-0`}>Desde<input required type="date" min={clinicToday()} value={o.start} onChange={(e) => change({ timeOff: v.timeOff.map((x) => x === o ? { start: e.target.value, end: x.end < e.target.value ? e.target.value : x.end } : x) })} className={FIELD} /></label>
                        <label className={`${LABEL} grow min-w-0`}>Hasta<input required type="date" min={o.start || clinicToday()} value={o.end} onChange={(e) => change({ timeOff: v.timeOff.map((x) => x === o ? { ...x, end: e.target.value } : x) })} className={FIELD} /></label>
                        <button type="button" aria-label="Quitar días bloqueados" onClick={() => change({ timeOff: v.timeOff.filter((x) => x !== o) })} className="w-11 h-11 shrink-0 flex items-center justify-center text-gray-700"><X size={18} /></button>
                    </div>
                ))}
                <button type="button" onClick={() => change({ timeOff: [...v.timeOff, { start: "", end: "" }] })} className={SECONDARY}><Plus size={16} />Bloquear días</button>
            </section>
            <div className="flex flex-wrap items-center gap-3">
                <button type="submit" disabled={busy} className={PRIMARY}>Guardar horario</button>
                {dirty && <p className="text-sm text-gray-700">Tienes cambios sin guardar.</p>}
            </div>
        </form>
    );
}

/** Horario de un profesional; "me" es el de la sesión. */
export default function ScheduleEditor({ professionalId, onSaved }: { professionalId: string; onSaved?: () => void }) {
    const url = `/api/schedule/${professionalId}`;
    const { data, failed, reload } = useApi<Schedule>(url);
    return data ? <Editor url={url} initial={data} onSaved={onSaved} /> : <Loading failed={failed} retry={reload} />;
}
