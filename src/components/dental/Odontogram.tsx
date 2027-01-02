"use client";

import { useMemo } from "react";
import axios from "axios";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { type Account, budgetDraft, type BudgetRow } from "@/components/patient-file/Money";
import { pushDraft } from "@/components/voice/useDraft";
import VoiceChart from "@/components/voice/VoiceChart";
import { decodeTooth, describe, type Finding, priceKey } from "@/lib/voice/parser";

export interface ToothRecordEntry {
    id: string;
    toothNumber: number;
    procedure: string;
    createdAt: string;
    doctor: { user: { name: string } };
}

interface OdontogramProps {
    /** También es el id del paciente. */
    draftKey: string;
    ortho?: boolean;
    records: ToothRecordEntry[];
    /** Debe rechazar la promesa si el servidor no guardó. */
    onAddRecord: (toothNumber: number, procedure: string) => Promise<void>;
    onSaved: () => void;
    renderTooth?: (tooth: number) => React.ReactNode;
}

export default function Odontogram({ draftKey, ortho, records, onAddRecord, onSaved, renderTooth }: OdontogramProps) {
    // La API entrega lo más reciente primero; el dibujo necesita el orden real.
    const saved = useMemo(() => [...records].reverse().map((r) => decodeTooth(r.toothNumber, r.procedure)), [records]);

    const handleSave = async (findings: Finding[]) => {
        const failed: Finding[] = [];
        for (const f of findings) {
            try { await onAddRecord(Number(f.n), describe(f)); } catch { failed.push(f); }
        }
        if (failed.length < findings.length) onSaved();
        return failed;
    };

    const userId = (useSession().data?.user as { id?: string } | undefined)?.id;
    const handleBudget = async (f: Finding) => {
        if (!userId) return;
        const key = priceKey(f);
        try {
            const { data } = await axios.get<Account>(`/api/clinical/${draftKey}/budgets`);
            const price = data.priceList?.[key] ?? (f.c === "corona" ? data.priceList?.corona : undefined);
            const row: BudgetRow = { name: f.c === "caries" ? "Tratamiento de caries" : key.charAt(0).toUpperCase() + key.slice(1), tooth: String(f.n), price: String(price ?? "") };
            if (pushDraft(userId, budgetDraft(draftKey), [row])) toast.success("Agregado al presupuesto. Revísalo y envíalo desde la pestaña Presupuesto y pagos.");
            else toast.info("Ya estaba en el presupuesto sin enviar.");
        } catch { toast.error("No se pudo agregar al presupuesto. Inténtalo de nuevo."); }
    };

    return (
        <div className="space-y-6">
            <VoiceChart draftKey={draftKey} area="dental" ortho={ortho} onBudget={handleBudget} saved={saved} onSave={handleSave} renderTooth={renderTooth} />
            <div className="bg-white p-5 md:p-8 rounded-3xl border border-gray-200 shadow-sm">
            <div className="space-y-3">
                <h4 className="text-xs font-bold text-gray-600 uppercase tracking-wider">Historial de procedimientos</h4>
                {records.length === 0 ? (
                    <p className="text-sm text-gray-600 italic py-4 text-center">Sin procedimientos registrados todavía.</p>
                ) : (
                    <div className="space-y-3">
                        {records.map((r) => (
                            <div key={r.id} className="flex items-start gap-4 p-4 bg-gray-50 rounded-2xl border border-gray-100">
                                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold text-sm shrink-0">
                                    {r.toothNumber}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm text-gray-700">{r.procedure}</p>
                                    <p className="text-xs text-gray-600 mt-1">
                                        {new Date(r.createdAt).toLocaleDateString("es-CO", { timeZone: "America/Bogota", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                                        {" · "}{r.doctor.user.name}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
            </div>
        </div>
    );
}
