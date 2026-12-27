"use client";

import { useState } from "react";
import axios from "axios";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { CARD, errorText, FIELD, H3, LABEL, Loading, PRIMARY, SECONDARY, useApi } from "@/components/patient-file/shared";
import SignaturePad from "@/components/patient-file/SignaturePad";
import { useBranding } from "@/components/providers/BrandingProvider";
import { DOCUMENT_TYPES } from "@/lib/documents";
import { isDentalSpecialty } from "@/lib/specialty";
import { CONDITIONS } from "@/lib/voice/parser";

type Data = Record<string, string | null> & { priceList?: Record<string, number> | null };

function Form({ initial, admin }: { initial: Data; admin: boolean }) {
    const { branding } = useBranding();
    const { priceList, ...rest } = initial;
    const [v, setV] = useState<Record<string, string | null>>(rest as Record<string, string | null>);
    const [prices, setPrices] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(priceList ?? {}).map(([k, n]) => [k, String(n)])));
    const [redraw, setRedraw] = useState(false);
    const [busy, setBusy] = useState(false);
    const text = (k: string, label: string, max = 100) => <label className={LABEL}>{label}<input maxLength={max} value={v[k] ?? ""} onChange={(e) => setV({ ...v, [k]: e.target.value })} className={FIELD} /></label>;
    const submit = async (e: React.FormEvent) => {
        e.preventDefault(); setBusy(true);
        try { await axios.put("/api/legal", admin ? { ...v, priceList: prices } : v); toast.success("Datos guardados"); setRedraw(false); } catch (err) { toast.error(errorText(err)); }
        setBusy(false);
    };
    return (
        <form onSubmit={submit} className="space-y-5">
            <section className={CARD}>
                <h3 className={H3}>{admin ? "Datos del centro" : "Mis datos profesionales"}</h3>
                <p className="text-sm">Aparecen en fórmulas, certificados y consentimientos.</p>
                <div className="grid sm:grid-cols-2 gap-4">
                    {admin ? <>{text("taxId", "NIT", 30)}{text("habilitationCode", "Código de habilitación (REPS)", 30)}{text("address", "Dirección", 200)}{text("phone", "Teléfono", 40)}</> : <>
                        <label className={LABEL}>Tipo de documento<select value={v.documentType ?? ""} onChange={(e) => setV({ ...v, documentType: e.target.value })} className={FIELD}><option value="">Elige uno</option>{Object.entries(DOCUMENT_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                        {text("documentNumber", "Número de documento", 30)}{text("license", "Registro o tarjeta profesional", 40)}{text("specialty", "Especialidad", 80)}
                    </>}
                </div>
            </section>
            {admin && isDentalSpecialty(branding.specialty) && (
                <section className={CARD}>
                    <h3 className={H3}>Precios por hallazgo, en pesos</h3>
                    <p className="text-sm">Se usan al traer los hallazgos del odontograma a un presupuesto. Puedes cambiarlos en cada uno.</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                        {CONDITIONS.filter((c) => c !== "sano" && c !== "ausente").map((c) => <label key={c} className={`${LABEL} capitalize`}>{c}<input inputMode="numeric" maxLength={9} value={prices[c] ?? ""} onChange={(e) => setPrices({ ...prices, [c]: e.target.value.replace(/\D/g, "") })} className={FIELD} /></label>)}
                    </div>
                </section>
            )}
            {!admin && (
                <section className={CARD}>
                    <h3 className={H3}>Mi firma</h3>
                    {v.signature && !redraw ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <><img src={v.signature} alt="Tu firma guardada" className="h-28 rounded-xl border border-gray-300 bg-white" /><button type="button" onClick={() => setRedraw(true)} className={SECONDARY}>Cambiar firma</button></>
                    ) : <SignaturePad onChange={(signature) => setV((x) => ({ ...x, signature: signature ?? initial.signature }))} />}
                </section>
            )}
            <button type="submit" disabled={busy} className={PRIMARY}>Guardar datos</button>
        </form>
    );
}

export default function LegalPage() {
    const { data: session } = useSession();
    const { data, failed, reload } = useApi<Data>("/api/legal");
    const role = (session?.user as { role?: string } | undefined)?.role;
    return <div className="max-w-3xl pb-20">{data && role ? <Form initial={data} admin={role === "ADMIN"} /> : <Loading failed={failed} retry={reload} />}</div>;
}
