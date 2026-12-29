"use client";

import { useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { DOCUMENT_TYPES } from "@/lib/documents";
import { CARD, errorText, FIELD, H3, LABEL, Loading, PRIMARY, useApi } from "./shared";

type Values = Record<"documentType" | "documentNumber" | "birthDate" | "sex" | "municipality" | "address" | "phone" | "insurer" | "allergies", string | null> & { whatsappOptIn: boolean };

function Form({ url, initial, onSaved }: { url: string; initial: Values; onSaved?: () => void }) {
    const [v, setV] = useState(initial);
    const [busy, setBusy] = useState(false);
    const text = (k: Exclude<keyof Values, "whatsappOptIn">, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) =>
        <label className={LABEL}>{label}<input value={v[k] ?? ""} onChange={(e) => setV({ ...v, [k]: e.target.value })} className={FIELD} {...props} /></label>;
    const submit = async (e: React.FormEvent) => {
        e.preventDefault(); setBusy(true);
        try { await axios.put(url, v); toast.success("Datos guardados"); onSaved?.(); } catch (err) { toast.error(errorText(err)); }
        setBusy(false);
    };
    return (
        <form onSubmit={submit} className={CARD}>
            <h3 className={H3}>Datos del paciente</h3>
            <div className="grid sm:grid-cols-2 gap-4">
                <label className={LABEL}>Tipo de documento<select value={v.documentType ?? ""} onChange={(e) => setV({ ...v, documentType: e.target.value })} className={FIELD}><option value="">Elige uno</option>{Object.entries(DOCUMENT_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                {text("documentNumber", "Número de documento", { maxLength: 30 })}
                {text("birthDate", "Fecha de nacimiento", { type: "date" })}
                <label className={LABEL}>Sexo en el documento<select value={v.sex ?? ""} onChange={(e) => setV({ ...v, sex: e.target.value })} className={FIELD}><option value="">Elige uno</option><option value="F">Femenino</option><option value="M">Masculino</option></select></label>
                {text("phone", "Celular", { type: "tel", maxLength: 30 })}
                {text("insurer", "EPS o aseguradora", { maxLength: 100 })}
                {text("municipality", "Municipio", { maxLength: 100 })}
                {text("address", "Dirección", { maxLength: 200 })}
            </div>
            {text("allergies", "Alergias (escribe «Ninguna conocida» si no tiene)", { maxLength: 500 })}
            <label className="flex gap-3 text-sm"><input type="checkbox" checked={v.whatsappOptIn} onChange={(e) => setV({ ...v, whatsappOptIn: e.target.checked })} className="mt-0.5 w-5 h-5 shrink-0" /><span>El paciente acepta recibir recordatorios de sus citas por WhatsApp</span></label>
            <button type="submit" disabled={busy} className={PRIMARY}>Guardar datos</button>
        </form>
    );
}

export default function Details({ patientId, onSaved }: { patientId: string; onSaved?: () => void }) {
    const url = `/api/clinical/${patientId}/details`;
    const { data, failed, reload } = useApi<Values>(url);
    return data ? <Form url={url} initial={data} onSaved={onSaved} /> : <Loading failed={failed} retry={reload} />;
}
