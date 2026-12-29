"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CARD, Loading, SECONDARY, useApi } from "@/components/patient-file/shared";
import { addDays, dayName, time12 } from "@/lib/voice/agenda";
import { clinicToday, mondayOf } from "@/lib/timezone";

interface Item { id: string; patientId: string; date: string; time: string; status: string; type: string; patient: string; professional: string }
const LOOK: Record<string, string> = { SCHEDULED: "bg-primary text-white", COMPLETED: "bg-gray-200 text-gray-800", NOSHOW: "bg-red-100 text-red-900" };
const NOTE: Record<string, string> = { COMPLETED: "Completada", NOSHOW: "No asistió" };

/** Semana de lunes a domingo. En el celular se ve como lista por día. */
export default function WeekView({ admin, onDay }: { admin?: boolean; onDay?: (date: string) => void }) {
    const today = clinicToday();
    const [monday, setMonday] = useState(() => mondayOf(today));
    const { data, failed, reload } = useApi<{ monday: string; appointments: Item[] }>(`/api/agenda/week?date=${monday}`);
    const ready = data?.monday === monday ? data : null;
    const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("es-CO", { weekday: "short", day: "numeric", timeZone: "UTC" });
    return (
        <section aria-label="Semana" className="space-y-4">
            <div className="flex items-center gap-2">
                <h3 className="grow text-lg font-semibold text-gray-900">{dayName(monday).replace(/^[^ ]+ /, "")} a {dayName(addDays(monday, 6)).replace(/^[^ ]+ /, "")}</h3>
                <button type="button" aria-label="Semana anterior" onClick={() => setMonday(addDays(monday, -7))} className={`${SECONDARY} w-11 !px-0`}><ChevronLeft size={20} /></button>
                <button type="button" aria-label="Semana siguiente" onClick={() => setMonday(addDays(monday, 7))} className={`${SECONDARY} w-11 !px-0`}><ChevronRight size={20} /></button>
            </div>
            {!ready ? <Loading failed={failed} retry={reload} /> : (
                <div className="grid gap-3 lg:grid-cols-7 lg:gap-2">
                    {Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((d) => {
                        const list = ready.appointments.filter((a) => a.date === d);
                        return (
                            <div key={d} className={`min-w-0 rounded-2xl border p-2 bg-white ${d === today ? "border-primary border-2" : "border-gray-200"}`}>
                                {onDay ? <button type="button" onClick={() => onDay(d)} className="min-h-11 w-full text-left px-1 text-sm font-semibold text-gray-900 first-letter:uppercase">{short(d)}</button> : <p className="min-h-11 flex items-center px-1 text-sm font-semibold text-gray-900 first-letter:uppercase">{short(d)}</p>}
                                {list.length === 0 && <p className="px-1 pb-1 text-sm text-gray-600">Sin citas</p>}
                                <ul className="space-y-1.5">
                                    {list.map((a) => (
                                        <li key={a.id}><Link href={`/dashboard/${admin ? "admin" : "psychologist"}/patients/${a.patientId}`} className={`block rounded-xl px-2.5 py-2 text-sm break-words ${LOOK[a.status] ?? LOOK.COMPLETED}`}>
                                            <span className="block font-semibold">{time12(a.time)}</span>{a.patient}
                                            {admin && <span className="block">{a.professional}</span>}
                                            {(NOTE[a.status] || a.type === "VIRTUAL") && <span className="block">{NOTE[a.status] || "Virtual"}</span>}
                                        </Link></li>
                                    ))}
                                </ul>
                            </div>
                        );
                    })}
                </div>
            )}
            {ready && ready.appointments.length === 0 && <p className={CARD}>No hay citas esta semana.</p>}
        </section>
    );
}
