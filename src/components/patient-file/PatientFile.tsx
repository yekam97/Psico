"use client";

import { useState } from "react";
import { isDentalSpecialty } from "@/lib/specialty";
import Consents from "./Consents";
import Details from "./Details";
import Documents from "./Documents";
import Images from "./Images";
import Money from "./Money";

const TABS = [["history", "Historia"], ["images", "Imágenes"], ["money", "Presupuesto y pagos"], ["documents", "Documentos"], ["consents", "Consentimientos"], ["details", "Datos"]] as const;

/** Ficha completa del paciente para el equipo del centro. `children` es la historia. */
export default function PatientFile({ patientId, patientName, specialty, admin = false, professionals = [], children }: {
    patientId: string; patientName: string; specialty?: string | null; admin?: boolean; professionals?: { id: string; name: string }[]; children: React.ReactNode;
}) {
    const [tab, setTab] = useState<(typeof TABS)[number][0]>("history");
    const dental = isDentalSpecialty(specialty);
    return (
        <div className="space-y-6 min-w-0">
            <div role="tablist" aria-label="Ficha del paciente" className="flex gap-2 overflow-x-auto pb-1">
                {TABS.map(([k, l]) => (
                    <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                        className={`shrink-0 min-h-11 px-4 rounded-xl text-sm font-semibold ${tab === k ? "bg-primary text-white" : "bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-800 dark:text-gray-200"}`}>{l}</button>
                ))}
            </div>
            {/* La historia queda montada: si no, al cambiar de pestaña se perdería lo dictado sin guardar */}
            <div hidden={tab !== "history"} className="space-y-8">{children}</div>
            {tab === "images" && <Images patientId={patientId} dental={dental} />}
            {tab === "money" && <Money patientId={patientId} dental={dental} admin={admin} />}
            {tab === "documents" && <Documents patientId={patientId} admin={admin} professionals={professionals} />}
            {tab === "consents" && <Consents patientId={patientId} patientName={patientName} staff />}
            {tab === "details" && <Details patientId={patientId} />}
        </div>
    );
}
