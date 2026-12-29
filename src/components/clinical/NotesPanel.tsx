"use client";

import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { CARD, day, errorText, FIELD, H3, LABEL, PRIMARY, SECONDARY } from "@/components/patient-file/shared";
import { useDraft } from "@/components/voice/useDraft";

export interface Note { id: string; content: string; createdAt: string; amendsId: string | null; voidedAt: string | null; voidedBy: string | null; voidReason: string | null; mine: boolean; psychologist: { user: { name: string | null } } }

function Entry({ n, all, url, extra, onDone }: { n: Note; all: Note[]; url: string; extra: object; onDone: () => void }) {
    const [mode, setMode] = useState<"amend" | "void" | null>(null);
    const [text, setText] = useState("");
    const [busy, setBusy] = useState(false);
    const toggle = (m: "amend" | "void") => { setMode(mode === m ? null : m); setText(""); };
    const submit = async (e: React.FormEvent) => {
        e.preventDefault(); setBusy(true);
        try {
            if (mode === "amend") await axios.post(url, { content: text, amendsId: n.id, ...extra });
            else await axios.delete(`${url}/${n.id}`, { data: { reason: text } });
            toast.success(mode === "amend" ? "Aclaración guardada" : "Nota anulada. Sigue visible en la historia.");
            setMode(null); setText(""); onDone();
        } catch (err) { toast.error(errorText(err)); }
        setBusy(false);
    };
    return (
        <article className={CARD}>
            <p className="text-sm text-gray-600">{n.amendsId ? "Aclaración. " : ""}{day(n.createdAt, true)}, {n.psychologist.user.name}</p>
            {n.voidedAt && <p className="font-semibold text-red-800">Anulada por {n.voidedBy}. Motivo: {n.voidReason}</p>}
            <p className={`whitespace-pre-wrap break-words text-gray-900 ${n.voidedAt ? "line-through decoration-gray-500" : ""}`}>{n.content}</p>
            {all.filter((x) => x.amendsId === n.id).reverse().map((x) => (
                <div key={x.id} className="border-l-4 border-secondary pl-4"><Entry n={x} all={all} url={url} extra={extra} onDone={onDone} /></div>
            ))}
            {!n.voidedAt && (
                <div className="flex flex-wrap gap-2">
                    {!n.amendsId && <button type="button" aria-expanded={mode === "amend"} onClick={() => toggle("amend")} className={SECONDARY}>Agregar aclaración</button>}
                    {n.mine && <button type="button" aria-expanded={mode === "void"} onClick={() => toggle("void")} className={SECONDARY}>Anular</button>}
                </div>
            )}
            {mode && (
                <form onSubmit={submit} className="space-y-3">
                    <label className={LABEL}>{mode === "amend" ? "Aclaración" : "¿Por qué la anulas?"}<textarea required autoFocus rows={mode === "amend" ? 3 : 2} maxLength={mode === "amend" ? 10000 : 200} value={text} onChange={(e) => setText(e.target.value)} className={FIELD} /></label>
                    <button type="submit" disabled={busy || !text.trim()} className={mode === "amend" ? PRIMARY : "min-h-11 px-5 rounded-xl bg-red-700 text-white font-semibold disabled:opacity-60"}>{mode === "amend" ? "Guardar aclaración" : "Anular nota"}</button>
                </form>
            )}
        </article>
    );
}

/** Notas de la historia. No se borran: se aclaran o se anulan con motivo. */
export default function NotesPanel({ patientId, notes, extra, onDone, hint }: { patientId: string; notes: Note[]; extra: object; onDone: () => void; hint?: string }) {
    const url = `/api/psychologist/notes/${patientId}`;
    const [text, setText, restored] = useDraft<string>(`nota:${patientId}`, "", (v) => !v.trim());
    const [busy, setBusy] = useState(false);
    const told = useRef(false);
    useEffect(() => { if (restored && !told.current) { told.current = true; toast.info("Recuperamos una nota que no habías guardado."); } }, [restored]);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault(); setBusy(true);
        try { await axios.post(url, { content: text, ...extra }); setText(""); toast.success("Nota guardada"); onDone(); } catch (err) { toast.error(errorText(err)); }
        setBusy(false);
    };
    return (
        <section aria-label="Notas" className="space-y-4">
            <form onSubmit={submit} className={CARD}>
                <h3 className={H3}>Nueva nota</h3>
                {hint && <p className="text-sm">{hint}</p>}
                <textarea required aria-label="Nueva nota" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Evolución, conducta, recomendaciones" className={FIELD} />
                <button type="submit" disabled={busy || !text.trim()} className={PRIMARY}>Guardar nota</button>
            </form>
            {notes.filter((n) => !n.amendsId).map((n) => <Entry key={n.id} n={n} all={notes} url={url} extra={extra} onDone={onDone} />)}
            {notes.length === 0 && <p className={CARD}>Todavía no hay notas.</p>}
        </section>
    );
}
