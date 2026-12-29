"use client";

import { useState } from "react";
import Link from "next/link";
import axios from "axios";
import { toast } from "sonner";
import { Video } from "lucide-react";
import WeekView from "@/components/agenda/WeekView";
import { CARD, errorText, FIELD, LABEL, Loading, PRIMARY, SECONDARY, useApi } from "@/components/patient-file/shared";
import { dayName, time12 } from "@/lib/voice/agenda";
import { clinicToday, formatClinicTime } from "@/lib/timezone";
import { knownAllergies } from "@/lib/people";

interface Appt {
    id: string; patientId: string; startTime: string; endTime: string; status: string; type: string; meetingLink: string | null; confirmedAt: string | null; notes: string | null;
    patient: { allergies: string | null; therapyInventory: { remaining: number } | null; user: { name: string | null } };
}
interface Data { today: string; daily: Appt[]; upcoming: Appt[]; unclosed: number; hasSchedule: boolean }
const STATUS: Record<string, string> = { COMPLETED: "Completada", CANCELLED: "Cancelada", NOSHOW: "No asistió" };
const hour = (d: string) => time12(formatClinicTime(new Date(d)));

function Card({ a, onDone }: { a: Appt; onDone: () => void }) {
    const [busy, setBusy] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const [reason, setReason] = useState("");
    const allergies = knownAllergies(a.patient.allergies), arrived = a.notes?.match(/\[Llegada (\d{2}:\d{2})\]/)?.[1];
    const set = async (status: string, ok: string, undo = false) => {
        setBusy(true);
        try {
            await axios.patch("/api/appointments/status", { id: a.id, status, cancellationReason: reason });
            toast.success(ok, undo ? { action: { label: "Deshacer", onClick: () => set("SCHEDULED", "La cita volvió a estar programada") }, duration: 8000 } : undefined);
            setCancelling(false); onDone();
        } catch (e) { toast.error(errorText(e)); }
        setBusy(false);
    };
    return (
        <article className={CARD}>
            <div className="flex gap-4">
                <p className="w-24 shrink-0 font-semibold text-gray-900">{hour(a.startTime)}<span className="block text-sm font-normal text-gray-600">a {hour(a.endTime)}</span></p>
                <div className="min-w-0">
                    <h4 className="text-lg font-semibold break-words"><Link href={`/dashboard/psychologist/patients/${a.patientId}`} className="text-primary underline underline-offset-4">{a.patient.user.name || "Sin nombre"}</Link></h4>
                    <p className="text-sm text-gray-700">{[a.type === "VIRTUAL" ? "Virtual" : "Presencial", a.status === "SCHEDULED" && (arrived ? `En sala desde las ${time12(arrived)}` : a.confirmedAt ? "Confirmó" : null)].filter(Boolean).join(", ")}</p>
                    {allergies && <p className="mt-1 text-sm font-semibold text-red-800">Alergias: {allergies}</p>}
                </div>
            </div>
            {a.status === "SCHEDULED" ? (
                <div className="flex flex-wrap gap-2">
                    {a.type === "VIRTUAL" && a.meetingLink && <a href={a.meetingLink} target="_blank" rel="noopener noreferrer" className={SECONDARY}><Video size={16} />Entrar a Google Meet</a>}
                    <button type="button" disabled={busy} onClick={() => set("COMPLETED", "Cita completada", true)} className={PRIMARY}>Finalizar</button>
                    <button type="button" disabled={busy} onClick={() => set("NOSHOW", "Marcada como «no asistió»", true)} className={SECONDARY}>No asistió</button>
                    <button type="button" aria-expanded={cancelling} disabled={busy} onClick={() => setCancelling(!cancelling)} className={SECONDARY}>Cancelar cita</button>
                </div>
            ) : (
                <div className="flex flex-wrap items-center gap-2">
                    <span className="px-4 py-2 rounded-xl bg-gray-100 text-sm font-semibold text-gray-800">{STATUS[a.status] ?? a.status}</span>
                    {a.status !== "CANCELLED" && <button type="button" disabled={busy} onClick={() => set("SCHEDULED", "La cita volvió a estar programada")} className={SECONDARY}>Deshacer</button>}
                </div>
            )}
            {cancelling && (
                <form className="space-y-3 border-t border-gray-200 pt-4" onSubmit={(e) => { e.preventDefault(); set("CANCELLED", "Cita cancelada. La sesión volvió al saldo del paciente."); }}>
                    <label className={LABEL}>Motivo, lo verá el paciente<textarea required autoFocus rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} className={FIELD} /></label>
                    <button type="submit" disabled={busy || !reason.trim()} className="min-h-11 px-5 rounded-xl bg-red-700 text-white font-semibold disabled:opacity-60">Confirmar cancelación</button>
                </form>
            )}
        </article>
    );
}

export default function ProfessionalHome() {
    const [view, setView] = useState<"day" | "week">("day");
    const { data, failed, reload } = useApi<Data>("/api/psychologist/appointments");
    if (!data) return <Loading failed={failed} retry={reload} />;
    const active = data.daily.filter((a) => a.status !== "CANCELLED").length;
    return (
        <div className="max-w-5xl space-y-6">
            <div className="flex flex-wrap items-end gap-4">
                <div className="grow">
                    <h2 className="text-2xl md:text-3xl font-semibold text-gray-900 first-letter:uppercase">{dayName(data.today)}</h2>
                    <p className="text-gray-700 mt-1">Tienes {active} {active === 1 ? "cita" : "citas"} hoy.</p>
                </div>
                <div role="group" aria-label="Vista" className="flex gap-2">
                    <button type="button" aria-pressed={view === "day"} onClick={() => { setView("day"); reload(); }} className={view === "day" ? PRIMARY : SECONDARY}>Día</button>
                    <button type="button" aria-pressed={view === "week"} onClick={() => setView("week")} className={view === "week" ? PRIMARY : SECONDARY}>Semana</button>
                </div>
            </div>
            {!data.hasSchedule && <div className={`${CARD} !border-amber-500`}><p className="font-semibold">Pon tu horario para empezar a recibir citas</p><p className="text-sm">Sin él, los pacientes no ven horas libres.</p><Link href="/dashboard/psychologist/availability" className={PRIMARY}>Poner mi horario</Link></div>}
            {data.unclosed > 0 && <p className={CARD}>{data.unclosed === 1 ? "Hay 1 cita de días anteriores" : `Hay ${data.unclosed} citas de días anteriores`} sin cerrar. Recepción puede marcarlas desde su agenda.</p>}
            {view === "week" ? <WeekView /> : (
                <>
                    <section aria-label="Agenda de hoy" className="space-y-3">
                        <h3 className="text-lg font-semibold text-gray-900">Agenda de hoy</h3>
                        {data.daily.length ? data.daily.map((a) => <Card key={a.id} a={a} onDone={reload} />) : <p className={CARD}>No tienes citas hoy.</p>}
                    </section>
                    <section aria-label="Próximas citas" className="space-y-3">
                        <h3 className="text-lg font-semibold text-gray-900">Próximas citas</h3>
                        {data.upcoming.length ? (
                            <ul className="rounded-3xl border border-gray-200 bg-white divide-y divide-gray-200">
                                {data.upcoming.map((a) => <li key={a.id}><Link href={`/dashboard/psychologist/patients/${a.patientId}`} className="min-h-14 px-5 py-3 flex flex-wrap gap-x-4 text-gray-900"><span className="font-semibold">{a.patient.user.name}</span><span className="text-gray-700">{dayName(clinicToday(new Date(a.startTime)))}, {hour(a.startTime)}{a.type === "VIRTUAL" ? ", virtual" : ""}</span></Link></li>)}
                            </ul>
                        ) : <p className={CARD}>No tienes citas en los próximos 30 días.</p>}
                    </section>
                </>
            )}
        </div>
    );
}
