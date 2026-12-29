"use client";

import { useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { CARD, ConfirmButton, day, errorText, FIELD, H3, LABEL, Loading, PRIMARY, SECONDARY, useApi } from "./shared";
import SignaturePad from "./SignaturePad";

interface Form { id: string; title: string; body: string; authorName: string; signerName: string | null; signedAt: string | null; voidedAt: string | null; createdAt: string }

const TEMPLATES: Record<string, { title: string; body: string }> = {
    datos: { title: "Autorización de tratamiento de datos personales", body: "Autorizo al centro a recolectar, guardar y usar mis datos personales y de salud para prestarme atención, llevar mi historia clínica, agendar citas y enviarme recordatorios.\n\nSé que los datos de salud son sensibles y que puedo decidir si los entrego. Puedo consultar, corregir o pedir que se retiren mis datos cuando la ley lo permita, escribiendo al centro.\n\nLa historia clínica se conserva por el tiempo que exige la ley." },
    procedimiento: { title: "Consentimiento informado para procedimiento", body: "Procedimiento: \nDiente o zona: \n\nMe explicaron en palabras claras en qué consiste, para qué sirve, sus riesgos más frecuentes y más graves, las otras opciones que tengo y qué puede pasar si no me lo hago.\n\nRiesgos explicados: \nAlternativas: \nCuidados posteriores: \n\nPude hacer preguntas y las respondieron. Sé que puedo retirar este consentimiento antes del procedimiento." },
    terapia: { title: "Consentimiento informado para atención psicológica", body: "Acepto iniciar un proceso de atención psicológica. Me explicaron sus objetivos, la duración aproximada de las sesiones y que los resultados dependen también de mi participación.\n\nLo que converse es confidencial, salvo que haya riesgo para mi vida o la de otras personas, o que una autoridad lo ordene según la ley.\n\nPuedo terminar el proceso cuando quiera." },
};

export default function Consents({ patientId, patientName, staff, signerId = "" }: { patientId: string; patientName: string; staff: boolean; signerId?: string }) {
    const url = `/api/clinical/${patientId}/consents`;
    const { data, failed, reload } = useApi<Form[]>(url);
    const [draft, setDraft] = useState<{ title: string; body: string } | null>(null);
    const [signing, setSigning] = useState<string | null>(null);
    const [signer, setSigner] = useState({ signerName: patientName, signerId });
    const [signature, setSignature] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    if (!data) return <Loading failed={failed} retry={reload} />;

    const run = async (work: () => Promise<unknown>, ok: string, after: () => void) => {
        setBusy(true);
        try { await work(); after(); toast.success(ok); reload(); } catch (e) { toast.error(errorText(e)); }
        setBusy(false);
    };
    return (
        <div className="space-y-5">
            {staff && (
                <form className={CARD} onSubmit={(e) => { e.preventDefault(); run(() => axios.post(url, draft), "Listo para firmar", () => setDraft(null)); }}>
                    <h3 className={H3}>Nuevo consentimiento</h3>
                    {!draft ? (
                        <div className="flex flex-col sm:flex-row flex-wrap gap-2">
                            {Object.entries(TEMPLATES).map(([k, t]) => <button key={k} type="button" onClick={() => setDraft({ ...t })} className={SECONDARY}>{t.title}</button>)}
                            <button type="button" onClick={() => setDraft({ title: "", body: "" })} className={SECONDARY}>En blanco</button>
                        </div>
                    ) : (
                        <>
                            <p className="text-sm">Es un texto base. Complétalo y hazlo revisar por un abogado antes de usarlo con pacientes.</p>
                            <label className={LABEL}>Título<input required maxLength={120} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className={FIELD} /></label>
                            <label className={LABEL}>Texto<textarea required minLength={20} maxLength={8000} rows={12} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} className={FIELD} /></label>
                            <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy} className={PRIMARY}>Crear para firmar</button><button type="button" onClick={() => setDraft(null)} className={SECONDARY}>Descartar</button></div>
                        </>
                    )}
                </form>
            )}
            {data.length === 0 && <p className={CARD}>No hay consentimientos.</p>}
            {data.map((f) => (
                <article key={f.id} className={`${CARD} ${f.voidedAt ? "opacity-70" : ""}`}>
                    <div className="flex flex-wrap justify-between gap-2"><h3 className={H3}>{f.title}</h3><span className="font-semibold">{f.voidedAt ? "Anulado" : f.signedAt ? "Firmado" : "Pendiente de firma"}</span></div>
                    <p className="text-sm text-gray-600 dark:text-gray-400">{f.signedAt ? `Firmó ${f.signerName}, ${day(f.signedAt, true)}` : `Creado por ${f.authorName}, ${day(f.createdAt)}`}</p>
                    {signing === f.id ? (
                        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!signature) return toast.error("Falta la firma."); run(() => axios.post(`/api/clinical-items/consents/${f.id}`, { ...signer, signature }), "Consentimiento firmado", () => { setSigning(null); setSignature(null); }); }}>
                            <div className="max-h-80 overflow-y-auto whitespace-pre-wrap rounded-xl bg-gray-50 dark:bg-gray-800 p-4" tabIndex={0}>{f.body}</div>
                            <label className={LABEL}>Nombre de quien firma<input required maxLength={120} value={signer.signerName} onChange={(e) => setSigner({ ...signer, signerName: e.target.value })} className={FIELD} /></label>
                            <label className={LABEL}>Número de documento<input required maxLength={30} value={signer.signerId} onChange={(e) => setSigner({ ...signer, signerId: e.target.value })} className={FIELD} /></label>
                            <SignaturePad onChange={setSignature} />
                            <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy || !signature} className={PRIMARY}>Leí el texto y firmo</button><button type="button" onClick={() => { setSigning(null); setSignature(null); }} className={SECONDARY}>Ahora no</button></div>
                        </form>
                    ) : (
                        <div className="flex flex-wrap gap-2">
                            {!f.signedAt && !f.voidedAt && <button type="button" onClick={() => { setSigning(f.id); setSignature(null); }} className={PRIMARY}>Leer y firmar</button>}
                            <a href={`/api/clinical-items/consents/${f.id}`} target="_blank" rel="noopener" className={SECONDARY}>Ver PDF</a>
                            {staff && !f.voidedAt && <ConfirmButton label="Anular" confirm="¿Anular?" onConfirm={() => run(() => axios.delete(`/api/clinical-items/consents/${f.id}`), "Consentimiento anulado", () => { })} />}
                        </div>
                    )}
                </article>
            ))}
        </div>
    );
}
