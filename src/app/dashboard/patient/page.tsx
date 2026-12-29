"use client";

import Link from "next/link";
import axios from "axios";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { CalendarPlus, Plus, Video } from "lucide-react";
import AppointmentActions from "@/components/patient-file/AppointmentActions";
import { CenterButtons, RequestButton, type Center } from "@/components/patient/CenterContact";
import { CARD, errorText, H3, Loading, PRIMARY, SECONDARY, useApi } from "@/components/patient-file/shared";
import { icsLink } from "@/lib/ics";
import { clinicToday, formatClinicTime } from "@/lib/timezone";
import { dayName, time12 } from "@/lib/voice/agenda";

interface Appt { id: string; startTime: string; endTime: string; status: string; type: string; meetingLink: string | null; confirmedAt: string | null; cancellationReason: string | null; psychologistId: string; psychologist: { user: { name: string | null } } }
interface Home {
    therapyBalance: number; sessions: string; appointments: Appt[]; center: Center | null; hasProfessional: boolean;
    pending: { consents: number; budgets: number }; waitlist: { id: string; professional: string; date: string | null }[];
    people: { id: string; name: string | null }[]; viewing: { id: string; name: string } | null;
}
const STATUS: Record<string, string> = { SCHEDULED: "Ya pasó", COMPLETED: "Completada", CANCELLED: "Cancelada", NOSHOW: "No asististe" };
const when = (d: string) => `${dayName(clinicToday(new Date(d)))}, ${time12(formatClinicTime(new Date(d)))}`;

export default function PatientHome() {
    const { data: session, update } = useSession();
    const { data, failed, reload } = useApi<Home>("/api/patient/dashboard");
    if (!data) return <Loading failed={failed} retry={reload} />;
    const next = data.appointments.filter((a) => a.status === "SCHEDULED" && new Date(a.startTime) > new Date()).reverse();
    const past = data.appointments.filter((a) => !next.includes(a));
    const abroad = Intl.DateTimeFormat().resolvedOptions().timeZone !== "America/Bogota";
    const pending = data.pending.consents + data.pending.budgets;
    const see = async (id: string | null) => { await update({ actingProfileId: id }); await reload(); };
    const leave = async (id: string) => { try { await axios.delete("/api/patient/waitlist", { params: { id } }); toast.success("Saliste de la lista de espera"); reload(); } catch (e) { toast.error(errorText(e)); } };

    return (
        <div className="max-w-4xl space-y-6">
            <div className="flex flex-wrap items-center gap-4">
                <h2 className="grow text-2xl md:text-3xl font-semibold text-gray-900">{data.viewing ? `Citas de ${data.viewing.name}` : `Hola, ${session?.user?.name || "paciente"}`}</h2>
                <Link href="/dashboard/patient/book" className={PRIMARY}><Plus size={18} />Nueva cita</Link>
            </div>

            {data.people.length > 0 && (
                <div role="group" aria-label="¿De quién quieres ver las citas?" className="flex flex-wrap gap-2">
                    <button type="button" aria-pressed={!data.viewing} onClick={() => see(null)} className={data.viewing ? SECONDARY : PRIMARY}>Yo</button>
                    {data.people.map((p) => <button key={p.id} type="button" aria-pressed={data.viewing?.id === p.id} onClick={() => see(p.id)} className={data.viewing?.id === p.id ? PRIMARY : SECONDARY}>{p.name}</button>)}
                </div>
            )}

            {pending > 0 && (
                <section className={`${CARD} !border-primary`}>
                    <h3 className={H3}>Tienes algo por revisar</h3>
                    <ul className="space-y-1">
                        {data.pending.consents > 0 && <li>{data.pending.consents === 1 ? "1 consentimiento por firmar" : `${data.pending.consents} consentimientos por firmar`}</li>}
                        {data.pending.budgets > 0 && <li>{data.pending.budgets === 1 ? "1 presupuesto por responder" : `${data.pending.budgets} presupuestos por responder`}</li>}
                    </ul>
                    <Link href="/dashboard/patient/health" className={PRIMARY}>Abrir Mi Salud</Link>
                </section>
            )}

            <section className={`${CARD} flex flex-wrap items-center gap-4 !space-y-0`}>
                <p className="grow"><span className="text-3xl font-bold text-gray-900">{data.therapyBalance}</span> {data.sessions.toLowerCase()} disponibles<span className="block text-sm text-gray-600">Se descuenta una al agendar y vuelve si cancelas a tiempo.</span></p>
                {data.therapyBalance === 0 && <RequestButton kind="recharge" label="Pedir recarga" done="Tu centro ya recibió el pedido." />}
            </section>

            <section aria-label="Próximas citas" className="space-y-3">
                <h3 className={H3}>Próximas citas</h3>
                {abroad && next.length > 0 && <p className="text-sm font-medium text-gray-800">Las horas son de Colombia.</p>}
                {next.length === 0 && <p className={CARD}>No tienes citas próximas.</p>}
                {next.map((a) => (
                    <article key={a.id} className={CARD}>
                        <h4 className="text-lg font-semibold text-gray-900 first-letter:uppercase">{when(a.startTime)}</h4>
                        <p className="text-gray-800">{a.psychologist.user.name}, {a.type === "VIRTUAL" ? "virtual" : "presencial"}</p>
                        {a.type === "IN_PERSON" && data.center?.address && <p className="text-sm text-gray-800">{data.center.name}, {data.center.address}</p>}
                        {a.type === "VIRTUAL" && !a.meetingLink && <p className="text-sm text-gray-800">Tu centro te enviará el enlace por el chat.</p>}
                        <div className="flex flex-wrap gap-2">
                            {a.type === "VIRTUAL" && a.meetingLink && <a href={a.meetingLink} target="_blank" rel="noopener noreferrer" className={PRIMARY}><Video size={16} />Entrar a la videollamada</a>}
                            <a download="cita.ics" href={icsLink({ id: a.id, startTime: a.startTime, endTime: a.endTime, title: `Cita con ${a.psychologist.user.name}`, place: a.meetingLink || data.center?.address || data.center?.name || "" })} className={SECONDARY}><CalendarPlus size={16} />Guardar en mi calendario</a>
                        </div>
                        <AppointmentActions appt={a} onDone={reload} contact={<CenterButtons center={data.center} />} />
                    </article>
                ))}
            </section>

            {data.waitlist.length > 0 && (
                <section className={CARD}>
                    <h3 className={H3}>Lista de espera</h3>
                    {data.waitlist.map((w) => <div key={w.id} className="flex flex-wrap items-center gap-2"><p className="grow">Con {w.professional}{w.date ? `, ${dayName(w.date)}` : ""}</p><button type="button" onClick={() => leave(w.id)} className={SECONDARY}>Salir de la lista</button></div>)}
                </section>
            )}

            {data.center && (
                <section className={CARD}>
                    <h3 className={H3}>{data.center.name}</h3>
                    {(data.center.address || data.center.phone) && <p>{[data.center.address, data.center.phone && `Teléfono ${data.center.phone}`].filter(Boolean).join(". ")}</p>}
                    <CenterButtons center={data.center} />
                    <p className="text-sm text-gray-700">Puedes mover o cancelar una cita hasta 12 horas antes.</p>
                </section>
            )}

            {past.length > 0 && (
                <section aria-label="Citas anteriores" className="space-y-3">
                    <h3 className={H3}>Citas anteriores</h3>
                    <ul className="rounded-3xl border border-gray-200 bg-white divide-y divide-gray-200">
                        {past.map((a) => <li key={a.id} className="px-5 py-3 flex flex-wrap items-center gap-x-4 gap-y-1"><span className="grow min-w-0 text-gray-900"><span className="block first-letter:uppercase">{when(a.startTime)}</span><span className="text-sm text-gray-700">{a.psychologist.user.name}{a.status === "CANCELLED" && a.cancellationReason ? `. Motivo: ${a.cancellationReason}` : ""}</span></span><span className="text-sm font-semibold text-gray-800">{STATUS[a.status]}</span></li>)}
                    </ul>
                </section>
            )}
        </div>
    );
}
