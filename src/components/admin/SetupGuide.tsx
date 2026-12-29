"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { CARD, H3, useApi } from "@/components/patient-file/shared";

type Setup = Record<"professional" | "hours" | "patient" | "balance" | "contact" | "appointment", boolean>;
const STEPS: [keyof Setup, string, string, string][] = [
    ["professional", "Crea un profesional", "Quien atiende. Puedes ser tú, con otro correo.", "/dashboard/admin/users?crear=PSYCHOLOGIST"],
    ["hours", "Ponle horario", "Sin horario, nadie ve horas libres. Usa el botón «Horario» del profesional.", "/dashboard/admin/users?ver=PSYCHOLOGIST"],
    ["patient", "Crea un paciente y asígnale el profesional", "Con su correo podrá pedir y mover citas.", "/dashboard/admin/users?crear=PATIENT"],
    ["balance", "Recarga sus sesiones", "Cada cita gasta una.", "/dashboard/admin/therapy"],
    ["contact", "Escribe la dirección y el teléfono del centro", "El paciente los ve en cada cita.", "/dashboard/legal"],
    ["appointment", "Agenda la primera cita", "Escribe o di «agenda a Laura mañana a las 3».", "/dashboard/admin/agenda"],
];

/** Lista de primeros pasos. Desaparece cuando el centro ya puede funcionar. */
export default function SetupGuide() {
    const { data } = useApi<Setup>("/api/admin/setup");
    if (!data || STEPS.every(([k]) => data[k])) return null;
    const next = STEPS.find(([k]) => !data[k])![0], done = STEPS.filter(([k]) => data[k]).length;
    return (
        <section className={CARD} aria-label="Primeros pasos">
            <h3 className={H3}>Primeros pasos: {done} de {STEPS.length}</h3>
            <ol className="space-y-1">
                {STEPS.map(([k, title, note, href], i) => (
                    <li key={k} className="flex gap-3 py-2">
                        <span className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-sm font-bold ${data[k] ? "bg-secondary text-primary-dark" : "bg-gray-100 text-gray-800"}`}>{data[k] ? <Check size={16} aria-label="Hecho" /> : i + 1}</span>
                        <div className="min-w-0">
                            {data[k] ? <p className="min-h-8 flex items-center text-gray-700">{title}</p> : <Link href={href} className="min-h-8 inline-flex items-center font-semibold text-primary underline underline-offset-4">{title}</Link>}
                            {k === next && <p className="text-sm text-gray-700">{note}</p>}
                        </div>
                    </li>
                ))}
            </ol>
        </section>
    );
}
