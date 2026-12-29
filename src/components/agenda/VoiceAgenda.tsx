"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import axios from "axios";
import WeekView from "./WeekView";
import { formatInTimeZone } from "date-fns-tz";
import { ChevronLeft, ChevronRight, Loader2, Mic, Square, Video, X } from "lucide-react";
import { CLINIC_TIMEZONE } from "@/lib/timezone";
import { type Action, type Appt, type Choice, type Day, addDays, dayName, describeAction, minutes, readOrder, type Read, resolveOrder, time12, warnings, whatsappLink } from "@/lib/voice/agenda";
import { useDictation } from "@/components/voice/useDictation";

const clinicNow = () => {
    const [date, time] = formatInTimeZone(new Date(), CLINIC_TIMEZONE, "yyyy-MM-dd HH:mm").split(" ");
    return { date, time };
};
const STATE: Record<string, { label: string; look: string }> = {
    SCHEDULED: { label: "Programada", look: "bg-primary text-white" },
    ARRIVED: { label: "En sala", look: "bg-secondary text-primary-dark" },
    COMPLETED: { label: "Completada", look: "bg-gray-200 text-gray-800" },
    CANCELLED: { label: "Cancelada", look: "bg-gray-100 text-gray-600 line-through" },
    NOSHOW: { label: "No asistió", look: "bg-red-100 text-red-900" },
};
const NEXT: Record<Exclude<Action["k"], "book">, string> = { arrive: "ARRIVED", done: "COMPLETED", cancel: "CANCELLED", noshow: "NOSHOW", move: "SCHEDULED", reopen: "SCHEDULED" };

interface Pending { id: number; action: Action; error?: string }

export default function VoiceAgenda() {
    const [date, setDate] = useState(() => clinicNow().date);
    const [day, setDay] = useState<Day | null>(null);
    const [loadError, setLoadError] = useState(false);
    const [pending, setPending] = useState<Pending[]>([]);
    const [choices, setChoices] = useState<{ question: string; options: Choice[] } | null>(null);
    const [selected, setSelected] = useState<string | null>(null);
    const [text, setText] = useState("");
    const [message, setMessage] = useState<{ text: string; bad?: boolean }>({ text: "" });
    const [saving, setSaving] = useState(false);
    const [week, setWeek] = useState(false);
    const [moving, setMoving] = useState<{ date: string; time: string } | null>(null);
    const [recharge, setRecharge] = useState<string | null>(null);
    const nextId = useRef(1);
    const shown = useRef(date);
    const input = useRef<HTMLInputElement>(null);
    // Las frases dictadas seguidas se atienden en orden, una a la vez.
    const queue = useRef<Promise<void>>(Promise.resolve());

    const load = useCallback(async (d: string): Promise<Day> => {
        const { data } = await axios.get<Day>("/api/admin/appointments", { params: { date: d } });
        if (shown.current === d) { setDay(data); setLoadError(false); }
        return data;
    }, []);

    const show = useCallback((d: string) => {
        if (shown.current !== d) setDay(null);
        shown.current = d;
        setDate(d); setSelected(null); setLoadError(false);
        return load(d).catch((e) => { if (shown.current === d) setLoadError(true); throw e; });
    }, [load]);

    useEffect(() => {
        load(shown.current).catch(() => setLoadError(true));
        // Otra persona puede agendar al mismo tiempo: se refresca al volver y cada minuto.
        const refresh = () => { if (!document.hidden) load(shown.current).catch(() => { }); };
        const timer = setInterval(refresh, 60_000);
        document.addEventListener("visibilitychange", refresh);
        return () => { clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
    }, [load]);

    const add = (action: Action) => {
        setChoices(null); setSelected(null);
        setPending((p) => {
            // Una cita solo puede tener un cambio pendiente: el último gana.
            const rest = action.k === "book" ? p : p.filter((x) => x.action.k === "book" || x.action.appt.id !== action.appt.id);
            return [...rest, { id: nextId.current++, action }];
        });
        setMessage({ text: `Entendí: ${describeAction(action)}` });
    };

    const save = async () => {
        if (saving || !pending.length) { if (!pending.length) setMessage({ text: "No hay nada por confirmar." }); return; }
        setSaving(true);
        let ok = 0, failed = 0;
        for (const { id, action: a } of pending) {
            try {
                if (a.k === "book") await axios.post("/api/admin/appointments", { patientId: a.patient.id, psychologistId: a.professional.id, startTime: `${a.date}T${a.time}:00`, type: a.type });
                else if (a.k === "move") await axios.patch("/api/admin/appointments", { id: a.appt.id, action: "move", date: a.toDate, time: a.toTime });
                else if (a.k === "arrive") await axios.patch("/api/admin/appointments", { id: a.appt.id });
                else await axios.patch("/api/appointments/status", { id: a.appt.id, status: NEXT[a.k], cancellationReason: a.k === "cancel" ? a.reason.trim() || undefined : undefined });
                ok++;
                setPending((p) => p.filter((x) => x.id !== id));
            } catch (e) {
                failed++;
                const error = (axios.isAxiosError(e) && e.response?.data?.error) || "No se pudo guardar. Revisa la conexión.";
                setPending((p) => p.map((x) => x.id === id ? { ...x, error } : x));
            }
        }
        await load(shown.current).catch(() => { });
        setMessage(failed ? { text: `${ok ? `Guardé ${ok}. ` : ""}Sin guardar: ${failed}. Mira el motivo.`, bad: true } : { text: `Guardado: ${ok} ${ok > 1 ? "cambios" : "cambio"}.` });
        setSaving(false);
    };

    // Segunda oportunidad: si las reglas no entienden, la IA ordena la frase. La
    // cita se sigue buscando aquí y nada se guarda sin confirmar.
    const askAI = async (raw: string): Promise<Read | null> => {
        if (!day?.ai || raw.trim().split(/\s+/).length < 3) return null;
        setMessage({ text: "Pensando…" });
        try { return (await axios.post<Read | null>("/api/admin/agenda/understand", { text: raw, shown: shown.current }, { timeout: 12_000 })).data || null; } catch { return null; }
    };

    const handle = async (raw: string, given?: Read) => {
        setRecharge(null); setWeek(false);
        const now = clinicNow(), read = given ?? readOrder(raw, now.date, shown.current);
        if ("error" in read) {
            const second = given ? null : await askAI(raw);
            if (second) return handle(raw, second);
            return setMessage({ text: read.error, bad: true });
        }
        if ("cmd" in read) {
            if (read.cmd === "save") return saveRef.current();
            setPending((p) => p.slice(0, -1));
            return setMessage({ text: "Quité el último cambio." });
        }
        try {
            if ("goTo" in read) { await show(read.goTo); return setMessage({ text: `Mostrando ${dayName(read.goTo)}.` }); }
            const data = read.order.date === shown.current ? await load(read.order.date) : await show(read.order.date);
            const r = resolveOrder(read.order, data, now);
            if ("error" in r && !r.recharge && !given) {
                const second = await askAI(raw);
                if (second && "order" in second) {
                    const d2 = second.order.date === shown.current ? data : await show(second.order.date);
                    if (!("error" in resolveOrder(second.order, d2, now))) return handle(raw, second);
                    if (second.order.date !== read.order.date) await show(read.order.date);
                }
            }
            if ("error" in r) { setChoices(null); setRecharge(r.recharge ?? null); setMessage({ text: r.error, bad: true }); }
            else if ("action" in r) { add(r.action); if (given) setMessage({ text: `Entendí con ayuda de la IA: ${describeAction(r.action).replace(/\.$/, "")}. Revísalo antes de confirmar.` }); }
            else { setChoices({ question: r.question, options: r.choices }); setMessage({ text: r.question }); }
        } catch { setMessage({ text: "No pude cargar la agenda. No cambié nada.", bad: true }); }
    };
    const saveRef = useRef(save);
    const handleRef = useRef(handle);
    useEffect(() => { saveRef.current = save; handleRef.current = handle; });
    const submit = (raw: string) => { if (raw.trim()) queue.current = queue.current.then(() => handleRef.current(raw)).catch(() => { }); };

    const mic = useDictation({ onFinal: submit, onPartial: setText, onError: (t) => setMessage({ text: t, bad: true }) });

    const today = clinicNow().date;
    const mine = pending.filter((p) => p.action.date === date || (p.action.k === "move" && p.action.toDate === date));
    const appts = day?.appointments ?? [];
    const drafts = mine.flatMap((p) => p.action.k === "book" ? [p.action] : []);
    const all = [...appts.map((a) => a.start), ...drafts.map((d) => d.time)].map((t) => Math.floor(minutes(t) / 60));
    const from = Math.min(8, ...all), to = Math.max(17, ...all);
    const picked = appts.find((a) => a.id === selected);
    const changeOf = (a: Appt) => mine.map((p) => p.action).find((x) => x.k !== "book" && x.k !== "reopen" && x.appt.id === a.id);

    return (
        <div className="max-w-5xl space-y-5 pb-20">
            <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-2xl md:text-3xl font-semibold text-gray-900 first-letter:uppercase grow">{dayName(date)}</h2>
                <button type="button" aria-pressed={week} onClick={() => setWeek(!week)} className={`min-h-11 px-4 rounded-xl font-medium ${week ? "bg-primary text-white" : "bg-white border border-gray-300 text-gray-800"}`}>Semana</button>
                <div className={week ? "hidden" : "flex gap-2"}>
                    <button type="button" onClick={() => show(addDays(date, -1)).catch(() => { })} aria-label="Día anterior" className="w-11 h-11 rounded-xl bg-white border border-gray-300 flex items-center justify-center text-gray-700"><ChevronLeft size={20} /></button>
                    <button type="button" onClick={() => show(today).catch(() => { })} disabled={date === today} className="min-h-11 px-4 rounded-xl bg-white border border-gray-300 font-medium text-gray-800 disabled:opacity-50">Hoy</button>
                    <button type="button" onClick={() => show(addDays(date, 1)).catch(() => { })} aria-label="Día siguiente" className="w-11 h-11 rounded-xl bg-white border border-gray-300 flex items-center justify-center text-gray-700"><ChevronRight size={20} /></button>
                </div>
            </div>

            <section className="voice-chart bg-white rounded-3xl border border-gray-200 shadow-sm p-4 md:p-6 space-y-4">
                <form onSubmit={(e) => { e.preventDefault(); submit(text); setText(""); }} className="flex flex-wrap gap-2">
                    {mic.supported && (
                        <button type="button" onClick={mic.toggle} aria-pressed={mic.listening}
                            className={`flex-1 sm:flex-none justify-center min-h-12 px-5 rounded-xl font-semibold flex items-center gap-2 ${mic.listening ? "bg-red-600 text-white" : "bg-secondary text-primary-dark"}`}>
                            {mic.listening ? <Square size={18} /> : <Mic size={18} />}{mic.listening ? "Parar" : "Hablar"}
                        </button>
                    )}
                    <input ref={input} value={text} onChange={(e) => setText(e.target.value)} aria-label="Escribe o dicta una orden" placeholder="Agenda a Sofía mañana a las 3"
                        className="order-first sm:order-none basis-full sm:basis-0 grow min-w-0 min-h-12 rounded-xl px-4 text-base bg-gray-100 text-gray-900 outline-none focus:ring-2 focus:ring-primary" />
                    <button type="submit" className="flex-1 sm:flex-none min-h-12 px-5 rounded-xl font-semibold bg-primary text-white">Agregar</button>
                </form>
                <p role="status" aria-live="polite" className={`text-sm min-h-5 ${message.bad ? "text-red-700" : "text-gray-600"}`}>
                    {message.text || "Prueba: «llegó Laura», «mueve la cita de Laura para mañana a las 4», «agenda del martes»."}
                </p>
                {recharge && <Link href={`/dashboard/admin/therapy?paciente=${recharge}`} className="inline-flex items-center min-h-11 px-4 rounded-xl bg-primary text-white font-semibold">Recargar saldo</Link>}

                {choices && (
                    <div className="space-y-2">
                        {choices.options.map((c, i) => (
                            <button key={i} type="button" onClick={() => add(c.action)} className="w-full min-h-12 px-4 py-2 rounded-xl border border-gray-300 text-left text-gray-900 hover:border-primary">
                                <span className="font-semibold">{c.label}</span>{c.detail && <span className="block text-sm text-gray-600 break-words">{c.detail}</span>}
                            </button>
                        ))}
                        <button type="button" onClick={() => { setChoices(null); setMessage({ text: "No cambié nada." }); }} className="min-h-11 px-2 text-sm font-semibold text-gray-700">Ninguna</button>
                    </div>
                )}

                {pending.length > 0 && (
                    <div className="rounded-2xl border border-secondary bg-secondary/10 p-4">
                        <h3 className="font-semibold text-gray-900">Por confirmar</h3>
                        <ul className="divide-y divide-secondary/30">
                            {pending.map(({ id, action: a, error }) => (
                                <li key={id} className="py-2">
                                    <div className="flex items-center gap-3 text-gray-900">
                                        <span className="flex-1 min-w-0 break-words">{describeAction(a)}</span>
                                        <button type="button" disabled={saving} onClick={() => setPending((p) => p.filter((x) => x.id !== id))} aria-label={`Quitar: ${describeAction(a)}`} className="w-11 h-11 shrink-0 flex items-center justify-center text-gray-700 disabled:opacity-40"><X size={18} /></button>
                                    </div>
                                    {a.k === "book" && <p className="text-sm text-gray-700">Se descuenta una sesión de su saldo (tiene {a.patient.remaining}) y se avisa a ambos.</p>}
                                    {a.k === "cancel" && (
                                        <>
                                            <p className="text-sm text-gray-700">Se devuelve la sesión y se avisa al paciente.</p>
                                            <input value={a.reason} disabled={saving} onChange={(e) => setPending((p) => p.map((x) => x.id === id ? { ...x, action: { ...a, reason: e.target.value } } : x))}
                                                aria-label="Motivo que verá el paciente" placeholder="Motivo que verá el paciente (opcional)" className="mt-2 w-full min-h-11 rounded-xl px-3 text-base bg-white border border-gray-300 text-gray-900" />
                                        </>
                                    )}
                                    {a.k === "move" && <p className="text-sm text-gray-700">Se avisa al paciente y al profesional.</p>}
                                    {day && warnings(a, day).map((w) => <p key={w} className="text-sm font-medium text-amber-800">Ojo: {w}</p>)}
                                    {error && <p className="text-sm font-medium text-red-700">{error}</p>}
                                </li>
                            ))}
                        </ul>
                        <button type="button" onClick={save} disabled={saving} className="mt-2 w-full min-h-12 rounded-xl bg-primary text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60">
                            {saving && <Loader2 className="animate-spin" size={18} />}Confirmar cambios
                        </button>
                    </div>
                )}
                {mic.supported && <p className="text-sm text-gray-600">El navegador puede enviar el audio a su proveedor (Google o Apple) para convertirlo en texto.</p>}
                {day?.ai && <p className="text-sm text-gray-600">Si no entendemos una frase, le preguntamos a la IA de Google sin enviarle nombres, teléfonos ni motivos.</p>}
            </section>

            {week && <WeekView admin onDay={(d) => { setWeek(false); show(d).catch(() => { }); }} />}
            <section hidden={week} aria-label="Citas del día" className="voice-chart bg-white rounded-3xl border border-gray-200 shadow-sm p-3 md:p-5">
                {loadError ? (
                    <div className="p-8 text-center text-gray-700">No se pudo cargar la agenda. <button type="button" onClick={() => show(date).catch(() => { })} className="min-h-11 px-3 font-semibold text-primary">Reintentar</button></div>
                ) : !day ? (
                    <div className="flex justify-center py-20"><Loader2 className="animate-spin text-primary" size={32} /></div>
                ) : Array.from({ length: to - from + 1 }, (_, i) => from + i).map((h) => {
                    const label = time12(`${String(h).padStart(2, "0")}:00`);
                    const inHour = (t: string) => Math.floor(minutes(t) / 60) === h;
                    return (
                        <div key={h} className="flex gap-3 border-t first:border-t-0 border-gray-200 py-1.5 min-h-14">
                            <button type="button" aria-label={`Agendar a las ${label}`} onClick={() => { setText(`Agenda a  a las ${h % 12 || 12} de la ${h < 12 ? "mañana" : "tarde"}`); input.current?.focus(); setTimeout(() => input.current?.setSelectionRange(9, 9)); }}
                                className="w-20 shrink-0 text-left text-sm text-gray-600 rounded-lg hover:text-primary px-1">{label}</button>
                            <div className="flex-1 min-w-0 grid sm:grid-cols-2 gap-1.5 content-start">
                                {appts.filter((a) => inHour(a.start)).map((a) => {
                                    const change = changeOf(a);
                                    const st = change?.k === "move" ? { label: "Por mover", look: "bg-primary text-white" } : STATE[change && change.k !== "book" ? NEXT[change.k] : a.status === "SCHEDULED" && a.arrivedAt ? "ARRIVED" : a.status];
                                    return (
                                        <button key={a.id} type="button" aria-expanded={selected === a.id} onClick={() => { setSelected(selected === a.id ? null : a.id); setMoving(null); }}
                                            className={`text-left rounded-xl px-3 py-2 min-h-11 ${st.look} ${change ? "pend" : ""} ${selected === a.id ? "ring-2 ring-offset-2 ring-secondary" : ""}`}>
                                            <span className="font-semibold break-words">{a.patient}</span>
                                            <span className="block text-sm">{a.start.endsWith(":00") ? "" : `${time12(a.start)}, `}{a.professional}{a.type === "VIRTUAL" && <Video size={14} className="inline ml-1.5" aria-label="Virtual" />}</span>
                                            <span className="block text-sm font-medium">{st.label}{a.status === "SCHEDULED" && a.confirmed && !a.arrivedAt && !change ? ", confirmada" : ""}{a.status === "SCHEDULED" && a.arrivedAt && !change ? ` desde las ${time12(a.arrivedAt)}` : ""}</span>
                                        </button>
                                    );
                                })}
                                {drafts.filter((d) => inHour(d.time)).map((d, i) => (
                                    <div key={`d${i}`} className="pend rounded-xl px-3 py-2 border-2 border-dashed border-primary text-gray-900">
                                        <span className="font-semibold break-words">{d.patient.name}</span>
                                        <span className="block text-sm">{d.time.endsWith(":00") ? "" : `${time12(d.time)}, `}{d.professional.name}</span>
                                        <span className="block text-sm font-medium">Por confirmar</span>
                                    </div>
                                ))}
                                {picked && inHour(picked.start) && (
                                    <div className="sm:col-span-2 flex flex-wrap gap-2 py-1" role="group" aria-label={`Acciones para ${picked.patient}`}>
                                        {picked.status !== "SCHEDULED" ? (picked.status !== "CANCELLED" && <button type="button" onClick={() => add({ k: "reopen", date, appt: picked })} className="min-h-11 px-4 rounded-xl border border-gray-300 text-sm font-medium text-gray-900 hover:border-primary">Deshacer: volver a programada</button>)
                                            : ([["arrive", "Llegó"], ["done", "Terminó"], ["noshow", "No asistió"], ["cancel", "Cancelar cita"]] as const)
                                            .filter(([k]) => k === "cancel" || (date <= today && !(k === "arrive" && picked.arrivedAt)))
                                            .map(([k, l]) => (
                                                <button key={k} type="button" onClick={() => add(k === "cancel" ? { k, date, appt: picked, reason: "" } : { k, date, appt: picked })}
                                                    className="min-h-11 px-4 rounded-xl border border-gray-300 text-sm font-medium text-gray-900 hover:border-primary">{l}</button>
                                            ))}
                                        {picked.status === "SCHEDULED" && <button type="button" aria-expanded={!!moving} onClick={() => setMoving(moving ? null : { date, time: picked.start })} className="min-h-11 px-4 rounded-xl border border-gray-300 text-sm font-medium text-gray-900 hover:border-primary">Mover</button>}
                                        <Link href={`/dashboard/admin/patients/${picked.patientId}`} className="min-h-11 px-4 rounded-xl border border-gray-300 text-sm font-medium text-gray-900 hover:border-primary flex items-center">Abrir ficha</Link>
                                        {picked.status === "SCHEDULED" && date >= today && whatsappLink(picked, date) && (
                                            <a href={whatsappLink(picked, date)!} target="_blank" rel="noopener noreferrer" className="min-h-11 px-4 rounded-xl border border-gray-300 text-sm font-medium text-gray-900 hover:border-primary flex items-center">Recordar por WhatsApp</a>
                                        )}
                                        {moving && (
                                            <form className="basis-full flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); add({ k: "move", date, appt: picked, toDate: moving.date, toTime: moving.time }); setMoving(null); }}>
                                                <label className="text-sm font-medium text-gray-900">Nuevo día<input type="date" required min={today} value={moving.date} onChange={(e) => setMoving({ ...moving, date: e.target.value })} className="block mt-1 min-h-11 px-3 rounded-xl border border-gray-300 bg-white text-base text-gray-900" /></label>
                                                <label className="text-sm font-medium text-gray-900">Hora<input type="time" required value={moving.time} onChange={(e) => setMoving({ ...moving, time: e.target.value })} className="block mt-1 min-h-11 px-3 rounded-xl border border-gray-300 bg-white text-base text-gray-900" /></label>
                                                <button type="submit" disabled={moving.date === date && moving.time === picked.start} className="min-h-11 px-4 rounded-xl bg-primary text-white font-semibold disabled:opacity-60">Mover aquí</button>
                                            </form>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </section>
        </div>
    );
}
