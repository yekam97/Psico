"use client";

import { useMemo, useState } from "react";
import { Loader2, Mic, Minus, Plus, Square, X } from "lucide-react";
import { type Area, type Command, type Finding, type Surface, CONDITIONS, describe, MATERIALS, parse, surfaceName, title } from "@/lib/voice/parser";
import { body, eyes, mouth, radar, toothSummary, xray } from "@/lib/voice/scenes";
import { type BodyCommand, bodyFacts, type BodyType, parseBody } from "@/lib/voice/body";
import Body3D from "./Body3D";
import BodyPanel, { type Zone } from "./BodyPanel";
import Mouth3D, { type Camera } from "./Mouth3D";
import { useDictation } from "./useDictation";
import { useDraft } from "./useDraft";

const NONE: Finding[] = [];

const EXAMPLES: Record<Area, string[]> = {
    dental: ["Caries oclusal y mesial en el 16", "Corona de zirconio en el 14", "Muéstrame el 36"],
    psico: ["Ansiedad 4, sueño 7", "Nota: retomó los paseos", "Tarea: registro de pensamientos"],
    opto: ["Ojo derecho esfera menos uno veinticinco eje noventa", "Ojo izquierdo agudeza veinte treinta"],
    med: ["Dolor en la rodilla derecha 7", "Tensión 130 85, saturación 94, peso 72", "Alergia a la penicilina"],
};

const BODY: Record<BodyType, string[]> = {
    med: EXAMPLES.med,
    ped: ["Talla 112, peso 19", "Temperatura 38.2", "Dolor en el abdomen 6"],
    gine: ["Embarazo de 32 semanas", "Posición podálica", "Tensión 110 70"],
    anes: ["Mallampati 2, ASA 1", "Ayuno de 8 horas", "Pulso 72, saturación 98"],
    cir: ["Incisión en la fosa iliaca derecha", "Trócar en el ombligo", "Retiro drenaje en el flanco izquierdo"],
};
const ORTHO = ["Brackets arriba", "Bracket caído en el 23", "Muéstrame el 13"];
const SURFACES: Surface[] = ["O", "M", "D", "V", "L"];
const ROWS = [[1, 2], [4, 3]].map(([a, b]) => [...[8, 7, 6, 5, 4, 3, 2, 1].map((i) => a * 10 + i), ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => b * 10 + i)]);
const CHIP = "min-h-11 px-4 rounded-xl text-sm font-medium first-letter:uppercase";
const tone = (on: boolean) => on ? "bg-primary text-white" : "bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200";
const STAGE = "shrink-0 min-h-11 px-4 rounded-xl text-sm font-medium";
const lit = (on: boolean) => on ? "bg-[#78d9c7] text-[#06231d]" : "bg-white/15";
const alike = (l: Finding[]) => l.length > 6 && l.every((f) => f.k === "tooth" && describe(f) === describe(l[0]));
/** Boca y cuerpo comparten la preferencia de este equipo: "3d", "plano" o nada. */
const PREF = "odontograma:vista";
const pref = () => { try { return localStorage.getItem(PREF); } catch { return null; } };

interface VoiceChartProps {
    area: Area;
    /** Paciente: lo dictado sin guardar se recupera si se sale de la página. */
    draftKey: string;
    /** Lo ya guardado, del más antiguo al más reciente. */
    saved: Finding[];
    /** Guarda y devuelve los hallazgos que NO se pudieron guardar. */
    onSave: (findings: Finding[]) => Promise<Finding[]>;
    /** Contenido extra para el diente elegido, p. ej. sus radiografías. */
    renderTooth?: (tooth: number) => React.ReactNode;
    /** Ortodoncia: muestra la simulación de alineación. */
    ortho?: boolean;
    /** Medicina: qué cuerpo mostrar. */
    body?: BodyType;
    /** Pasa un hallazgo ya guardado al presupuesto. */
    onBudget?: (finding: Finding) => void;
}

export default function VoiceChart({ area, draftKey, saved, onSave, renderTooth, ortho, body: bodyType = "med", onBudget }: VoiceChartProps) {
    const [pending, setPending, restored] = useDraft<Finding[]>(`dictado:${area}:${draftKey}`, NONE, (v) => !v.length);
    const [text, setText] = useState("");
    const [message, setMessage] = useState<{ text: string; bad?: boolean }>({ text: "" });
    const [open, setOpen] = useState(true);
    const [tooth, setTooth] = useState<number | null>(null);
    const [surfaces, setSurfaces] = useState<Surface[]>([]);
    const [rx, setRx] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);
    // Vista 3D: mientras carga, o si el equipo no puede, queda el dibujo plano
    const [flat, setFlat] = useState(() => (area !== "dental" && area !== "med") || (typeof window !== "undefined" && pref() === "plano"));
    const [ready, setReady] = useState(false);
    const [roots, setRoots] = useState(false);
    const [implant, setImplant] = useState<{ tooth: number; build: 0 | 1 } | null>(null);
    const [progress, setProgress] = useState<number | null>(null);
    const [notice, setNotice] = useState("");
    const [camera, setCamera] = useState<Camera | null>(null);
    const [inside, setInside] = useState(bodyType !== "cir");
    const [zone, setZone] = useState<Zone | null>(null);
    const examples = ortho ? ORTHO : area === "med" ? BODY[bodyType] : EXAMPLES[area];
    const has3D = area === "dental" || area === "med", show3D = has3D && !flat;
    const all = useMemo(() => [...saved, ...pending.map((p) => ({ ...p, pend: true }))], [saved, pending]);

    const svg = area === "dental" ? mouth(all, open, tooth) : area === "psico" ? radar(all) : area === "opto" ? eyes(all) : body(all);
    const facts = useMemo(() => bodyFacts(area === "med" ? all : NONE), [area, all]);
    const allergy = area === "med" ? all.filter((f) => f.k === "allergy").pop() : undefined;

    const choose = (n: number) => { setTooth(n); setSurfaces([]); setImplant(null); setCamera({ tooth: n }); };
    const close3D = () => { setReady(false); setImplant(null); setProgress(null); };
    const switchView = (toFlat: boolean) => {
        setFlat(toFlat); close3D(); setNotice("");
        try { localStorage.setItem(PREF, toFlat ? "plano" : "3d"); } catch { /* solo dura esta visita */ }
    };
    const onFail = (why: "fail" | "slow") => {
        if (why === "slow" && pref() === "3d") return; // lo eligió a propósito
        setFlat(true); close3D();
        setNotice(why === "slow" ? "El 3D iba lento en este equipo. Te dejamos el dibujo plano." : "Este navegador no pudo mostrar el 3D. Te dejamos el dibujo plano.");
    };
    const openImplant = (build: 0 | 1) => {
        const have = all.filter((f) => f.k === "tooth" && f.c === "implante").map((f) => Number(f.n)), n = tooth && have.includes(tooth) ? tooth : have.pop();
        if (!n) return setMessage({ text: "Primero registra un implante. Por ejemplo, «implante en el 46».", bad: true });
        setTooth(n); setImplant({ tooth: n, build });
        if (!implant) setCamera({ view: "Implante" });
        setMessage({ text: build ? "Armando el implante." : "Implante por piezas." });
    };
    const viewRoot = (n: number) => {
        choose(n);
        if (show3D) setRoots(true); else setRx(n);
        setMessage({ text: `Raíz del diente ${n}. Es un esquema, no una radiografía del paciente.` });
    };

    const add = (findings: Finding[], notes: string[] = []) => {
        setPending((p) => [...p, ...findings]);
        const teeth = findings.filter((f) => f.k === "tooth"), last = teeth[teeth.length - 1];
        if (last) {
            if (teeth.length < 5) choose(Number(last.n)); else { setImplant(null); setCamera({ view: "Frente" }); }
            if (last.c === "implante" || last.c === "endodoncia") setRoots(true);
        }
        setMessage({ text: ["Entendí: " + (alike(findings) ? `${describe(findings[0])} en ${findings.length} dientes` : findings.map(title).join(". ")) + ".", ...notes].join(" ") });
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
        } else if (c.k === "jaw") { setOpen(c.open); setImplant(null); setMessage({ text: c.open ? "Boca abierta." : "Boca cerrada." }); }
        else if (c.k === "show") { choose(c.n); setMessage({ text: `Diente ${c.n}: ${toothSummary(all, c.n)}.` }); }
        else if (c.k === "rx") viewRoot(c.n);
        else if (!show3D) setMessage({ text: "Esa vista solo está en el modelo 3D.", bad: true });
        else if (c.k === "roots") { setRoots(c.on); setImplant(null); setMessage({ text: c.on ? "Encía transparente: se ven las raíces." : "Encía normal." }); }
        else if (c.k === "implant") openImplant(c.build);
        else if (c.k === "view") { setImplant(null); setCamera({ view: c.v }); setMessage({ text: `Vista: ${c.v.toLowerCase()}.` }); }
        else if (ortho) { setProgress(c.v); setMessage({ text: `Simulación al ${c.v} %. No es el pronóstico del paciente.` }); }
        else setMessage({ text: "La simulación de avance es para ortodoncia.", bad: true });
    };

    const runBody = (c: BodyCommand) => {
        if (!show3D) return setMessage({ text: "Esa vista solo está en el modelo 3D.", bad: true });
        if (c.k === "inside") { setInside(c.on); setMessage({ text: c.on ? "Por dentro: se ven los órganos." : "Por fuera." }); }
        else { setCamera({ view: c.v }); setMessage({ text: `Vista: ${c.v.toLowerCase()}.` }); }
    };
    // Los botones de un mismo dato se corrigen entre sí; no se acumulan
    const put = (f: Finding, swap?: boolean) => {
        if (swap) setPending((p) => p.filter((x) => !(x.k === f.k && (f.k !== "anes" || x.n === f.n))));
        add([f]);
    };

    const submit = (raw: string) => {
        if (!raw.trim()) return;
        const own = area === "med" ? parseBody(raw, bodyType) : { out: [], err: [], rest: raw };
        if (own.cmd) return runBody(own.cmd);
        const more = own.rest ? parse(own.rest, area) : { out: [], err: [] }, out = [...own.out, ...more.out], err = [...own.err, ...more.err];
        if (more.cmd) return runCommand(more.cmd);
        if (out.length) add(out, err);
        else setMessage({ text: err.join(" "), bad: true });
    };
    const { supported: canListen, listening, toggle: toggleMic } = useDictation({
        onFinal: submit,
        onPartial: setText,
        onError: (t) => setMessage({ text: t, bad: true }),
    });

    const touched = new Set(all.filter((f) => f.k === "tooth" && f.c !== "sano").map((f) => Number(f.n)));
    // Del diente elegido, sin repetidos y a partir del último «sano»
    const own = all.filter((f) => f.k === "tooth" && Number(f.n) === tooth), sound = own.map((f) => f.c).lastIndexOf("sano");
    const same = (a: Finding, b: Finding) => describe(a) === describe(b) && a.x === b.x && !a.pend === !b.pend;
    const mine = own.slice(Math.max(0, sound)).filter((f, i, l) => !l.slice(i + 1).some((x) => same(x, f)));
    const crown = mine.filter((f) => f.c === "corona").pop();
    // «Brackets arriba» agrega diez a la vez: se muestran en una sola línea
    const group = alike(pending);
    const setMaterial = (m: (typeof MATERIALS)[number]) => {
        if (!crown || !tooth || crown.m === m) return;
        if (!crown.pend) return add([{ k: "tooth", n: tooth, c: "corona", s: [], m }]);
        setPending((p) => { const i = p.map((f) => f.c === "corona" && Number(f.n) === tooth).lastIndexOf(true); return p.map((f, x) => x === i ? { ...f, m } : f); });
        setMessage({ text: `Corona de ${m} en el ${tooth}.` });
    };

    const pickTooth = (target: EventTarget) => {
        const g = (target as Element).closest?.("[data-n]");
        if (!g) return;
        const n = Number(g.getAttribute("data-n"));
        choose(n);
        setMessage({ text: `Diente ${n}: ${toothSummary(all, n)}.` });
    };

    return (
        <section className="voice-chart bg-white dark:bg-[#1a1a1a] rounded-3xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden">
            <div className="bg-[#0e2639] text-white p-3 md:p-5">
                {show3D ? (
                    <>
                        <div className="relative h-[56svh] max-h-[540px] min-h-72 rounded-2xl overflow-hidden bg-[radial-gradient(ellipse_at_50%_42%,#1d4a69,#0e2639_72%)]">
                            {!ready && <div aria-hidden="true" className="absolute inset-0 flex justify-center [&_svg]:h-full [&_svg]:w-auto [&_svg]:max-w-full" dangerouslySetInnerHTML={{ __html: svg }} />}
                            {area === "med" ? <Body3D type={bodyType} facts={facts} inside={inside} camera={camera} onFail={onFail} onReady={() => setReady(true)}
                                onPick={(z) => { setZone(z); setMessage({ text: "Zona elegida. Abajo puedes marcarla." }); }} /> : <Mouth3D findings={all} open={open} tooth={tooth} roots={roots} implant={implant} progress={progress ?? 100} camera={camera} onFail={onFail} onReady={() => setReady(true)}
                                onPick={(n, face) => {
                                    if (n === tooth) setSurfaces((v) => v.includes(face) ? v.filter((x) => x !== face) : [...v, face]);
                                    else { setTooth(n); setSurfaces([face]); }
                                    setMessage({ text: `Diente ${n}, cara ${surfaceName(face, n)}: ${toothSummary(all, n)}.` });
                                }} />}
                            {!ready && <p className="absolute bottom-2 inset-x-0 text-center text-sm">Preparando el modelo 3D…</p>}
                            {ready && (
                                <div className="absolute right-2 top-2 flex flex-col gap-2">
                                    <button type="button" aria-label="Acercar" onClick={() => setCamera({ zoom: .75 })} className="w-11 h-11 flex items-center justify-center rounded-xl bg-[#0b1f2e]/80"><Plus size={20} /></button>
                                    <button type="button" aria-label="Alejar" onClick={() => setCamera({ zoom: 1.33 })} className="w-11 h-11 flex items-center justify-center rounded-xl bg-[#0b1f2e]/80"><Minus size={20} /></button>
                                </div>
                            )}
                        </div>
                        <div role="group" aria-label="Vistas" className="mt-3 flex gap-2 overflow-x-auto pb-1">
                            {area === "med" ? <>
                                <button type="button" aria-pressed={inside} onClick={() => setInside(!inside)} className={`${STAGE} ${lit(inside)}`}>Por dentro</button>
                                {["Frente", "Espalda", "Lado", "Tronco"].map((v) => <button key={v} type="button" onClick={() => setCamera({ view: v })} className={`${STAGE} ${lit(false)}`}>{v}</button>)}
                            </> : implant ? <>
                                <button type="button" onClick={() => choose(implant.tooth)} className={`${STAGE} ${lit(false)}`}>Volver a la boca</button>
                                <button type="button" onClick={() => openImplant(implant.build ? 0 : 1)} className={`${STAGE} ${lit(false)}`}>{implant.build ? "Separar piezas" : "Armar implante"}</button>
                            </> : <>
                                <button type="button" aria-pressed={open} onClick={() => setOpen(!open)} className={`${STAGE} ${lit(open)}`}>Boca abierta</button>
                                <button type="button" aria-pressed={roots} onClick={() => setRoots(!roots)} className={`${STAGE} ${lit(roots)}`}>Raíces</button>
                                {["Frente", "Lado derecho", "Lado izquierdo", "Arriba", "Abajo"].map((v) => <button key={v} type="button" onClick={() => setCamera({ view: v })} className={`${STAGE} ${lit(false)}`}>{v}</button>)}
                            </>}
                        </div>
                    </>
                ) : (
                    <div
                        className="[&_svg]:block [&_svg]:w-full [&_svg]:h-auto [&_svg]:max-h-[62vh]"
                        onClick={(e) => pickTooth(e.target)}
                        onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && (e.target as Element).closest?.("[data-n]")) { e.preventDefault(); pickTooth(e.target); } }}
                        dangerouslySetInnerHTML={{ __html: svg }}
                    />
                )}
                {allergy && <p className={`mt-2 rounded-xl bg-red-800 px-4 py-3 font-semibold ${allergy.pend ? "pend" : ""}`}>{allergy.x}</p>}
                {area === "dental" && rx && !show3D && (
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
                <form onSubmit={(e) => { e.preventDefault(); submit(text); setText(""); }} className="flex flex-wrap gap-2">
                    {canListen && (
                        <button type="button" onClick={toggleMic} aria-pressed={listening}
                            className={`flex-1 sm:flex-none justify-center min-h-12 px-5 rounded-xl font-semibold flex items-center gap-2 ${listening ? "bg-red-600 text-white" : "bg-secondary text-primary-dark"}`}>
                            {listening ? <Square size={18} /> : <Mic size={18} />}{listening ? "Parar" : "Hablar"}
                        </button>
                    )}
                    <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Escribe o dicta un hallazgo" placeholder={examples[0]}
                        className="order-first sm:order-none basis-full sm:basis-0 grow min-w-0 min-h-12 rounded-xl px-4 text-base bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100 outline-none focus:ring-2 focus:ring-primary" />
                    <button type="submit" className="flex-1 sm:flex-none min-h-12 px-5 rounded-xl font-semibold bg-primary text-white">Agregar</button>
                </form>

                <p role="status" aria-live="polite" className={`text-sm min-h-5 ${message.bad ? "text-red-700 dark:text-red-700" : "text-gray-600 dark:text-gray-300"}`}>
                    {message.text || `Prueba: «${examples.slice(0, 2).join("», «")}».`}
                </p>

                {pending.length > 0 && (
                    <div className="rounded-2xl border border-secondary bg-secondary/10 p-4">
                        <h4 className="font-semibold text-gray-900 dark:text-gray-100">Por confirmar</h4>
                        {restored && <p className="text-sm text-gray-800 dark:text-gray-200">Recuperamos lo que habías dictado y no guardaste.</p>}
                        <ul>
                            {group ? (
                                <li className="flex items-center gap-3 py-1 text-gray-800 dark:text-gray-200">
                                    <span className="flex-1 min-w-0">{describe(pending[0])} en {pending.length} dientes: {pending.map((f) => f.n).join(", ")}</span>
                                    <button type="button" disabled={saving} onClick={() => setPending([])} aria-label="Quitar todos" className="w-11 h-11 flex items-center justify-center text-gray-600 dark:text-gray-300 disabled:opacity-40"><X size={18} /></button>
                                </li>
                            ) : pending.map((f, i) => (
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
                {show3D && ortho && (progress === null
                    ? <button type="button" onClick={() => { setProgress(0); setImplant(null); setCamera({ view: "Frente" }); }} className={`${CHIP} ${tone(false)}`}>Simular alineación</button>
                    : <div className="space-y-1">
                        <label className="block font-semibold text-gray-900 dark:text-gray-100">Simulación: {progress} %<input type="range" min={0} max={100} step={5} value={progress} onChange={(e) => setProgress(Number(e.target.value))} className="block w-full h-11 accent-primary" /></label>
                        <p className="text-sm text-gray-700 dark:text-gray-300">Ejemplo genérico para explicar el tratamiento. No son los dientes ni el pronóstico de este paciente.</p>
                        <button type="button" onClick={() => setProgress(null)} className={`${CHIP} ${tone(false)}`}>Cerrar simulación</button>
                    </div>)}
                {area === "med" && <BodyPanel type={bodyType} facts={facts} zone={zone} onZone={setZone} put={put} />}
                {show3D && area === "dental" && (
                    <div className="overflow-x-auto pb-1" role="group" aria-label="Elegir diente">
                        {ROWS.map((row, i) => (
                            <div key={i} className="flex gap-1 mb-1 min-w-max md:min-w-0">
                                {row.map((n, x) => (
                                    <button key={n} type="button" aria-pressed={n === tooth} aria-label={`Diente ${n}, ${toothSummary(all, n)}`} onClick={() => { choose(n); setMessage({ text: `Diente ${n}: ${toothSummary(all, n)}.` }); }}
                                        className={`w-11 md:w-auto md:flex-1 min-h-11 rounded-lg text-sm font-medium ${x === 7 ? "mr-2" : ""} ${tone(n === tooth)} ${touched.has(n) ? "border-b-4 border-secondary" : ""}`}>{n}</button>
                                ))}
                            </div>
                        ))}
                    </div>
                )}
                {notice && <p role="status" className="text-sm text-gray-700 dark:text-gray-300">{notice}</p>}
                {has3D && <button type="button" onClick={() => switchView(!flat)} className="min-h-11 text-sm font-semibold text-primary dark:text-primary-light">{flat ? area === "med" ? "Ver el cuerpo en 3D" : "Ver la boca en 3D" : "Usar el dibujo plano"}</button>}
                {area === "dental" && tooth && renderTooth?.(tooth)}
                {area === "dental" && tooth && (
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <p className="font-semibold text-gray-900 dark:text-gray-100">Diente {tooth}</p>
                            <button type="button" onClick={() => viewRoot(tooth)} className="min-h-11 px-3 text-sm font-semibold text-primary dark:text-primary-light">Ver raíz</button>
                        </div>
                        {mine.length > 0 && (
                            <ul className="divide-y divide-gray-200 dark:divide-gray-800 text-gray-800 dark:text-gray-200">
                                {mine.map((f, i) => (
                                    <li key={i} className="flex flex-wrap items-center justify-between gap-x-3">
                                        <span className="min-w-0 break-words py-2">{f.c === "otro" ? f.x : describe(f)}{f.pend && <span className="text-sm text-gray-600 dark:text-gray-400"> (por confirmar)</span>}</span>
                                        {!f.pend && onBudget && !["sano", "ausente", "otro"].includes(f.c!) && <button type="button" onClick={() => onBudget(f)} aria-label={`Pasar al presupuesto: ${title(f)}`} className="min-h-11 text-sm font-semibold text-primary dark:text-primary-light">Pasar al presupuesto</button>}
                                    </li>
                                ))}
                            </ul>
                        )}
                        {show3D && !implant && mine.some((f) => f.c === "implante") && <button type="button" onClick={() => openImplant(0)} className={`${CHIP} ${tone(false)}`}>Ver implante por piezas</button>}
                        {crown && (
                            <div className="flex flex-wrap gap-2" role="group" aria-label="Material de la corona">
                                <span className="basis-full text-sm text-gray-700 dark:text-gray-300">{crown.m ? "Material de la corona" : "¿De qué material es la corona?"}</span>
                                {MATERIALS.map((m) => <button key={m} type="button" aria-pressed={crown.m === m} onClick={() => setMaterial(m)} className={`${CHIP} ${tone(crown.m === m)}`}>{m}</button>)}
                            </div>
                        )}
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

                {canListen && <p className="text-sm text-gray-600 dark:text-gray-400">El navegador puede enviar el audio a su proveedor (Google o Apple) para convertirlo en texto. No digas el nombre ni el documento del paciente.</p>}
            </div>
        </section>
    );
}
