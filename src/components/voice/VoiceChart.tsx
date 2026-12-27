"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Loader2, Mic, Square, X } from "lucide-react";
import { type Area, type Command, type Finding, type Surface, CONDITIONS, parse, surfaceName, title } from "@/lib/voice/parser";
import { body, eyes, mouth, radar, toothSummary, xray } from "@/lib/voice/scenes";

const EXAMPLES: Record<Area, string[]> = {
    dental: ["Caries oclusal y mesial en el 16", "Endodoncia en el 36", "Radiografía del 36"],
    psico: ["Ansiedad 4, sueño 7", "Nota: retomó los paseos", "Tarea: registro de pensamientos"],
    opto: ["Ojo derecho esfera menos uno veinticinco eje noventa", "Ojo izquierdo agudeza veinte treinta"],
    med: ["Dolor en la rodilla derecha 7", "Tensión 130 85, pulso 78", "Alergia a la penicilina"],
};

const SURFACES: Surface[] = ["O", "M", "D", "V", "L"];

interface VoiceChartProps {
    area: Area;
    /** Lo ya guardado, del más antiguo al más reciente. */
    saved: Finding[];
    /** Guarda y devuelve los hallazgos que NO se pudieron guardar. */
    onSave: (findings: Finding[]) => Promise<Finding[]>;
}

// La API de voz del navegador no está en los tipos de TypeScript.
interface Recognition {
    lang: string; continuous: boolean; interimResults: boolean;
    start(): void; stop(): void; abort(): void;
    onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
    onend: (() => void) | null;
    onerror: ((e: { error: string }) => void) | null;
}

const noSubscribe = () => () => { };
const hasSpeech = () => "SpeechRecognition" in window || "webkitSpeechRecognition" in window;

export default function VoiceChart({ area, saved, onSave }: VoiceChartProps) {
    const [pending, setPending] = useState<Finding[]>([]);
    const [text, setText] = useState("");
    const [message, setMessage] = useState<{ text: string; bad?: boolean }>({ text: "" });
    const [open, setOpen] = useState(true);
    const [tooth, setTooth] = useState<number | null>(null);
    const [surfaces, setSurfaces] = useState<Surface[]>([]);
    const [rx, setRx] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);
    const [listening, setListening] = useState(false);
    const canListen = useSyncExternalStore(noSubscribe, hasSpeech, () => false);
    const recognition = useRef<Recognition | null>(null);
    const submitRef = useRef<(t: string) => void>(() => { });

    useEffect(() => {
        return () => { const r = recognition.current; if (r) { r.onend = r.onresult = r.onerror = null; r.abort(); } };
    }, []);

    const all = useMemo(() => [...saved, ...pending.map((p) => ({ ...p, pend: true }))], [saved, pending]);

    const svg = area === "dental" ? mouth(all, open, tooth) : area === "psico" ? radar(all) : area === "opto" ? eyes(all) : body(all);
    const allergy = area === "med" ? all.filter((f) => f.k === "allergy").pop() : undefined;

    const add = (findings: Finding[], notes: string[] = []) => {
        setPending((p) => [...p, ...findings]);
        setMessage({ text: ["Entendí: " + findings.map(title).join(". ") + ".", ...notes].join(" ") });
    };

    const save = async () => {
        if (saving) return;
        if (!pending.length) return setMessage({ text: "No hay nada por guardar." });
        const batch = pending;
        setSaving(true);
        let failed = batch;
        try { failed = await onSave(batch); } catch { /* se conserva todo lo pendiente */ }
        // Lo dictado mientras guardaba también se conserva.
        setPending((p) => p.filter((f) => !batch.includes(f) || failed.includes(f)));
        setMessage(failed.length
            ? { text: `No se guardaron ${failed.length}. Siguen aquí para reintentar.`, bad: true }
            : { text: `Guardado: ${batch.length} ${batch.length > 1 ? "registros" : "registro"}.` });
        setSaving(false);
    };

    const runCommand = (c: Command) => {
        if (c.k === "save") save();
        else if (c.k === "undo") {
            const last = pending[pending.length - 1];
            setPending((p) => p.slice(0, -1));
            setMessage({ text: last ? `Quité: ${title(last)}.` : "No hay cambios por confirmar." });
        } else if (c.k === "jaw") { setOpen(c.open); setMessage({ text: c.open ? "Boca abierta." : "Boca cerrada." }); }
        else { setRx(c.n); setTooth(c.n); setMessage({ text: `Mostrando el diente ${c.n}.` }); }
    };

    const submit = (raw: string) => {
        if (!raw.trim()) return;
        const { out, cmd, err } = parse(raw, area);
        if (cmd) return runCommand(cmd);
        if (out.length) add(out, err);
        else setMessage({ text: err.join(" "), bad: true });
    };
    useEffect(() => { submitRef.current = submit; });

    const toggleMic = () => {
        if (listening) return recognition.current?.stop();
        const w = window as unknown as Record<string, new () => Recognition>;
        const r = new (w.SpeechRecognition || w.webkitSpeechRecognition)();
        r.lang = "es-CO"; r.continuous = true; r.interimResults = true;
        r.onresult = (e) => {
            let partial = "";
            for (let i = e.resultIndex; i < e.results.length; i++) {
                const t = e.results[i][0].transcript;
                if (e.results[i].isFinal) submitRef.current(t); else partial += t;
            }
            setText(partial);
        };
        r.onerror = (e) => {
            if (e.error === "no-speech" || e.error === "aborted") return;
            setMessage({ text: e.error === "not-allowed" ? "El navegador no tiene permiso para usar el micrófono." : "El micrófono no respondió. Puedes escribir la orden.", bad: true });
        };
        r.onend = () => { setListening(false); setText(""); };
        recognition.current = r;
        try { r.start(); setListening(true); } catch { setMessage({ text: "No se pudo iniciar el micrófono.", bad: true }); }
    };

    const pickTooth = (target: EventTarget) => {
        const g = (target as Element).closest?.("[data-n]");
        if (!g) return;
        const n = Number(g.getAttribute("data-n"));
        setTooth(n); setSurfaces([]);
        setMessage({ text: `Diente ${n}: ${toothSummary(all, n)}.` });
    };

    return (
        <section className="voice-chart bg-white dark:bg-[#1a1a1a] rounded-3xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden">
            <div className="bg-[#0e2639] text-white p-3 md:p-5">
                <div
                    className="[&_svg]:block [&_svg]:w-full [&_svg]:h-auto [&_svg]:max-h-[62vh]"
                    onClick={(e) => pickTooth(e.target)}
                    onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && (e.target as Element).closest?.("[data-n]")) { e.preventDefault(); pickTooth(e.target); } }}
                    dangerouslySetInnerHTML={{ __html: svg }}
                />
                {allergy && <p className={`mt-2 rounded-xl bg-red-800 px-4 py-3 font-semibold ${allergy.pend ? "pend" : ""}`}>{allergy.x}</p>}
                {area === "dental" && rx && (
                    <div className="mt-3 mx-auto max-w-md rounded-2xl bg-black/60 border border-white/20 p-3">
                        <div className="flex items-center justify-between">
                            <p className="font-semibold">Diente {rx}, vista de raíz</p>
                            <button type="button" onClick={() => setRx(null)} aria-label="Cerrar vista de raíz" className="w-11 h-11 flex items-center justify-center"><X size={20} /></button>
                        </div>
                        <div className="[&_svg]:max-h-56 [&_svg]:mx-auto" dangerouslySetInnerHTML={{ __html: xray(all, rx) }} />
                        <p className="text-sm text-white/70 mt-2">Esquema de los hallazgos, no una radiografía del paciente.</p>
                    </div>
                )}
            </div>

            <div className="p-4 md:p-6 space-y-4">
                {area === "dental" && tooth && (
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <p className="font-semibold text-gray-900 dark:text-gray-100">Diente {tooth}</p>
                            <button type="button" onClick={() => setRx(tooth)} className="min-h-11 px-3 text-sm font-semibold text-primary dark:text-primary-light">Ver raíz</button>
                        </div>
                        <div className="flex flex-wrap gap-2" role="group" aria-label="Caras del diente">
                            {SURFACES.map((s) => (
                                <button key={s} type="button" aria-pressed={surfaces.includes(s)}
                                    onClick={() => setSurfaces((v) => v.includes(s) ? v.filter((x) => x !== s) : [...v, s])}
                                    className={`min-h-11 px-4 rounded-xl text-sm font-medium capitalize ${surfaces.includes(s) ? "bg-primary text-white" : "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200"}`}>
                                    {surfaceName(s, tooth)}
                                </button>
                            ))}
                        </div>
                        <div className="flex flex-wrap gap-2" role="group" aria-label="Hallazgo">
                            {CONDITIONS.map((c) => (
                                <button key={c} type="button"
                                    onClick={() => { const whole = !["caries", "resina", "amalgama", "sellante", "fractura"].includes(c); add([{ k: "tooth", n: tooth, c, s: whole ? [] : surfaces }]); setSurfaces([]); }}
                                    className="min-h-11 px-4 rounded-xl text-sm font-medium capitalize border border-gray-300 dark:border-gray-700 text-gray-800 dark:text-gray-200 hover:border-primary">
                                    {c}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                <form onSubmit={(e) => { e.preventDefault(); submit(text); setText(""); }} className="flex flex-wrap gap-2">
                    {canListen && (
                        <button type="button" onClick={toggleMic} aria-pressed={listening}
                            className={`flex-1 sm:flex-none justify-center min-h-12 px-5 rounded-xl font-semibold flex items-center gap-2 ${listening ? "bg-red-600 text-white" : "bg-secondary text-primary-dark"}`}>
                            {listening ? <Square size={18} /> : <Mic size={18} />}{listening ? "Parar" : "Hablar"}
                        </button>
                    )}
                    <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Escribe o dicta un hallazgo" placeholder={EXAMPLES[area][0]}
                        className="order-first sm:order-none basis-full sm:basis-0 grow min-w-0 min-h-12 rounded-xl px-4 text-base bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100 outline-none focus:ring-2 focus:ring-primary" />
                    <button type="submit" className="flex-1 sm:flex-none min-h-12 px-5 rounded-xl font-semibold bg-primary text-white">Agregar</button>
                </form>

                <p role="status" aria-live="polite" className={`text-sm min-h-5 ${message.bad ? "text-red-700 dark:text-red-400" : "text-gray-600 dark:text-gray-300"}`}>
                    {message.text || `Prueba: «${EXAMPLES[area].slice(0, 2).join("», «")}».`}
                </p>

                {pending.length > 0 && (
                    <div className="rounded-2xl border border-secondary bg-secondary/10 p-4">
                        <h4 className="font-semibold text-gray-900 dark:text-gray-100">Por confirmar</h4>
                        <ul>
                            {pending.map((f, i) => (
                                <li key={i} className="flex items-center gap-3 py-1 text-gray-800 dark:text-gray-200">
                                    <span className="flex-1 min-w-0 break-words">{title(f)}</span>
                                    <button type="button" disabled={saving} onClick={() => setPending((p) => p.filter((x) => x !== f))} aria-label={`Quitar ${title(f)}`} className="w-11 h-11 flex items-center justify-center text-gray-600 dark:text-gray-300 disabled:opacity-40"><X size={18} /></button>
                                </li>
                            ))}
                        </ul>
                        <button type="button" onClick={save} disabled={saving} className="mt-2 w-full min-h-12 rounded-xl bg-primary text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60">
                            {saving && <Loader2 className="animate-spin" size={18} />}Guardar en la historia
                        </button>
                    </div>
                )}
                {canListen && <p className="text-sm text-gray-600 dark:text-gray-400">El navegador puede enviar el audio a su proveedor (Google o Apple) para convertirlo en texto. No digas el nombre ni el documento del paciente.</p>}
            </div>
        </section>
    );
}
