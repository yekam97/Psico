"use client";

import { useState } from "react";
import axios from "axios";
import Link from "next/link";
import { toast } from "sonner";
import { X } from "lucide-react";
import { DOCUMENT_LABELS, type DocumentKind, type Medicine } from "@/lib/documents";
import { CARD, ConfirmButton, day, errorText, FIELD, H3, LABEL, Loading, PRIMARY, SECONDARY, useApi } from "./shared";

interface Doc { id: string; kind: DocumentKind; createdAt: string; voidedAt: string | null; professional: { user: { name: string | null } } }
const EMPTY: Medicine = { name: "", dose: "", route: "", frequency: "", duration: "", quantity: "" };
const MED: [keyof Medicine, string, string][] = [["name", "Medicamento, concentración y forma", "Ej.: nombre genérico, mg, tableta"], ["dose", "Dosis", ""], ["route", "Vía", "Oral"], ["frequency", "Frecuencia", ""], ["duration", "Duración", ""], ["quantity", "Cantidad total", ""]];

export function DocumentList({ docs, onVoid }: { docs: Doc[]; onVoid?: (id: string) => void }) {
    return docs.map((d) => (
        <article key={d.id} className={`${CARD} ${d.voidedAt ? "opacity-70" : ""}`}>
            <div className="flex flex-wrap justify-between gap-2"><h3 className={H3}>{DOCUMENT_LABELS[d.kind]}</h3>{d.voidedAt && <span className="font-semibold">Anulado</span>}</div>
            <p className="text-sm text-gray-600 dark:text-gray-400">{d.professional.user.name}, {day(d.createdAt, true)}</p>
            <div className="flex flex-wrap gap-2">
                <a href={`/api/clinical-items/documents/${d.id}`} target="_blank" rel="noopener" className={SECONDARY}>Ver PDF</a>
                {d.kind === "RDA" && <a href={`/api/clinical-items/documents/${d.id}?format=json`} className={SECONDARY}>Descargar FHIR</a>}
                {onVoid && !d.voidedAt && <ConfirmButton label="Anular" confirm="¿Anular?" onConfirm={() => onVoid(d.id)} />}
            </div>
        </article>
    ));
}

export default function Documents({ patientId, admin, professionals, allergies }: { allergies: string | null; patientId: string; admin: boolean; professionals: { id: string; name: string }[] }) {
    const url = `/api/clinical/${patientId}/documents`;
    const { data, failed, reload } = useApi<Doc[]>(url);
    const [kind, setKind] = useState<DocumentKind | null>(null);
    const [f, setF] = useState({ diagnosis: "", code: "", text: "", reason: "", professionalId: "" });
    const [meds, setMeds] = useState<Medicine[]>([EMPTY]);
    const [busy, setBusy] = useState(false);
    const [checked, setChecked] = useState(false);
    const [reuse, setReuse] = useState<{ last: Medicine[]; frequent: Medicine[] } | null>(null);
    if (!data) return <Loading failed={failed} retry={reload} />;
    const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

    const submit = async (e: React.FormEvent) => {
        e.preventDefault(); setBusy(true);
        try {
            await axios.post(url, { kind, ...f, professionalId: f.professionalId || professionals[0]?.id, medicines: kind === "PRESCRIPTION" ? meds : undefined, allergiesChecked: checked });
            setKind(null); setChecked(false); setMeds([EMPTY]); setF({ diagnosis: "", code: "", text: "", reason: "", professionalId: "" });
            toast.success("Documento creado"); reload();
        } catch (err) { toast.error(errorText(err)); }
        setBusy(false);
    };
    const kinds: DocumentKind[] = admin ? ["RDA"] : ["PRESCRIPTION", "CERTIFICATE", "RDA"];
    return (
        <div className="space-y-5">
            <form onSubmit={submit} className={CARD}>
                <h3 className={H3}>{kind ? DOCUMENT_LABELS[kind] : "Nuevo documento"}</h3>
                {!kind ? (
                    <>
                        <div className="flex flex-wrap gap-2">{kinds.map((k) => <button key={k} type="button" onClick={() => { setKind(k); if (k === "PRESCRIPTION") axios.get(`${url}?reuse=1`).then((r) => setReuse(r.data)).catch(() => { }); }} className={SECONDARY}>{DOCUMENT_LABELS[k]}</button>)}</div>
                        {admin ? <p className="text-sm">Las fórmulas y certificados los emite el profesional desde su cuenta.</p>
                            : <p className="text-sm">Salen con tu registro y firma. <Link href="/dashboard/legal" className="font-semibold text-primary dark:text-primary-light underline">Revisar mis datos legales</Link></p>}
                    </>
                ) : (
                    <>
                        {kind === "RDA" && <p className="text-sm">Es un borrador para preparar la información. No se envía a MinSalud.</p>}
                        {kind === "RDA" && admin && professionals.length > 1 && <label className={LABEL}>Profesional<select value={f.professionalId || professionals[0].id} onChange={set("professionalId")} className={FIELD}>{professionals.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
                        {kind === "RDA" && <label className={LABEL}>Motivo de consulta<textarea required rows={2} maxLength={1000} value={f.reason} onChange={set("reason")} className={FIELD} /></label>}
                        {kind !== "CERTIFICATE" && (
                            <div className="grid sm:grid-cols-[1fr_140px] gap-3">
                                <label className={LABEL}>Diagnóstico<input required={kind === "RDA"} maxLength={300} value={f.diagnosis} onChange={set("diagnosis")} className={FIELD} /></label>
                                <label className={LABEL}>CIE-10<input required={kind === "RDA"} maxLength={6} placeholder="K021" value={f.code} onChange={set("code")} className={FIELD} /></label>
                            </div>
                        )}
                        {kind === "PRESCRIPTION" && allergies && <p role="alert" className="rounded-xl bg-red-800 px-4 py-3 font-semibold text-white">Alergias del paciente: {allergies}</p>}
                        {kind === "PRESCRIPTION" && reuse && reuse.last.length + reuse.frequent.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                                {reuse.last.length > 0 && <button type="button" onClick={() => setMeds(reuse.last)} className={SECONDARY}>Repetir la última fórmula</button>}
                                {reuse.frequent.map((m) => <button key={m.name} type="button" onClick={() => setMeds((l) => [...l.filter((x) => Object.values(x).some(Boolean)), m])} className={SECONDARY}>+ {m.name}</button>)}
                            </div>
                        )}
                        {kind === "PRESCRIPTION" && meds.map((m, n) => (
                            <fieldset key={n} className="rounded-2xl border border-gray-200 dark:border-gray-700 p-4">
                                <legend className="px-1 font-semibold">Medicamento {n + 1}</legend>
                                <div className="grid sm:grid-cols-2 gap-3">
                                    {MED.map(([k, label, hint]) => <label key={k} className={`${LABEL} ${k === "name" ? "sm:col-span-2" : ""}`}>{label}<input required maxLength={80} placeholder={hint} value={m[k]} onChange={(e) => setMeds((l) => l.map((x, i) => i === n ? { ...x, [k]: e.target.value } : x))} className={FIELD} /></label>)}
                                </div>
                                {meds.length > 1 && <button type="button" onClick={() => setMeds((l) => l.filter((_, i) => i !== n))} className="mt-2 min-h-11 inline-flex items-center gap-1 text-sm font-semibold"><X size={16} />Quitar</button>}
                            </fieldset>
                        ))}
                        {kind === "PRESCRIPTION" && <button type="button" onClick={() => setMeds((l) => [...l, EMPTY])} className={SECONDARY}>Agregar medicamento</button>}
                        <label className={LABEL}>{kind === "CERTIFICATE" ? "Texto del certificado" : kind === "PRESCRIPTION" ? "Indicaciones (opcional)" : "Conducta y recomendaciones (opcional)"}<textarea required={kind === "CERTIFICATE"} rows={kind === "CERTIFICATE" ? 8 : 3} maxLength={4000} value={f.text} onChange={set("text")} className={FIELD} /></label>
                        {kind === "PRESCRIPTION" && allergies && <label className="flex gap-3 text-sm font-semibold"><input type="checkbox" required checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5 w-5 h-5 shrink-0" /><span>Revisé que ningún medicamento cause estas alergias: {allergies}</span></label>}
                        <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy} className={PRIMARY}>{kind === "RDA" ? "Crear borrador" : "Emitir con mi firma"}</button><button type="button" onClick={() => setKind(null)} className={SECONDARY}>Descartar</button></div>
                    </>
                )}
            </form>
            {data.length === 0 && <p className={CARD}>No hay documentos.</p>}
            <DocumentList docs={data} onVoid={async (id) => { try { await axios.delete(`/api/clinical-items/documents/${id}`); reload(); } catch (e) { toast.error(errorText(e)); } }} />
        </div>
    );
}
