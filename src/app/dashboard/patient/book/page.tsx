"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import axios from "axios";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Loader2, MapPin, Search, Video } from "lucide-react";
import { CenterButtons, RequestButton, type Center } from "@/components/patient/CenterContact";
import { CARD, errorText, FIELD, H3, LABEL, Loading, PRIMARY, SECONDARY, useApi } from "@/components/patient-file/shared";
import { matches } from "@/lib/people";
import { addDaysTo, clinicToday } from "@/lib/timezone";
import { dayName, time12 } from "@/lib/voice/agenda";

interface Doctor { id: string; name: string; specialty: string }
interface Home { therapyBalance: number; sessions: string; center: Center | null; viewing: { name: string } | null; waitlist: { id: string; psychologistId: string; date: string | null }[] }
interface Slots { slots: string[]; next: string | null }

function Booking() {
    const router = useRouter();
    // El paso va en la dirección, para que "Atrás" en el celular vuelva al paso anterior
    const doctorId = useSearchParams().get("con");
    const home = useApi<Home>("/api/patient/dashboard");
    const list = useApi<Doctor[]>("/api/patient/psychologists");
    const [search, setSearch] = useState("");
    const [type, setType] = useState<"IN_PERSON" | "VIRTUAL">("IN_PERSON");
    const [date, setDate] = useState(() => clinicToday());
    const [day, setDay] = useState<(Slots & { key: string }) | null>(null);
    const [time, setTime] = useState("");
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState<{ meetingLink: string | null } | null>(null);
    const key = `${doctorId}|${date}`, abroad = Intl.DateTimeFormat().resolvedOptions().timeZone !== "America/Bogota";

    useEffect(() => {
        if (!doctorId || !date) return;
        let live = true;
        axios.get<Slots>(`/api/patient/availability/${doctorId}`, { params: { date } })
            .then((r) => { if (live) setDay({ ...r.data, key: `${doctorId}|${date}` }); })
            .catch((e) => { if (live) toast.error(errorText(e, "No se pudieron cargar los horarios.")); });
        return () => { live = false; };
    }, [doctorId, date]);

    if (!home.data || !list.data) return <Loading failed={home.failed || list.failed} retry={() => { home.reload(); list.reload(); }} />;
    const { center, therapyBalance, sessions, viewing, waitlist } = home.data, doctor = list.data.find((d) => d.id === doctorId);
    const slots = day?.key === key ? day : null, waiting = waitlist.find((w) => w.psychologistId === doctorId && w.date === date);
    const refresh = () => axios.get<Slots>(`/api/patient/availability/${doctorId}`, { params: { date } }).then((r) => setDay({ ...r.data, key })).catch(() => { });

    const book = async () => {
        setBusy(true);
        try { setDone((await axios.post("/api/patient/appointments", { psychologistId: doctorId, startTime: `${date}T${time}:00`, type })).data); }
        catch (e) { toast.error(errorText(e, "No se pudo agendar la cita. Inténtalo de nuevo.")); setTime(""); refresh(); }
        setBusy(false);
    };
    const wait = async (on: boolean) => {
        setBusy(true);
        try { if (on) await axios.post("/api/patient/waitlist", { psychologistId: doctorId, date }); else await axios.delete("/api/patient/waitlist", { params: { id: waiting!.id } }); await home.reload(); }
        catch (e) { toast.error(errorText(e)); }
        setBusy(false);
    };

    if (done && doctor) return (
        <section className={`${CARD} text-center`}>
            <CheckCircle2 size={48} className="mx-auto text-green-700" />
            <h2 className="text-2xl font-semibold text-gray-900">Cita programada</h2>
            <p className="text-lg first-letter:uppercase">{dayName(date)}, {time12(time)}{abroad ? " (hora de Colombia)" : ""}</p>
            <p>{viewing ? `${viewing.name} con ` : "Con "}{doctor.name}, {type === "VIRTUAL" ? "virtual" : "presencial"}</p>
            {type === "IN_PERSON" ? center?.address && <p>{center.name}, {center.address}</p>
                : <p>{done.meetingLink ? "El enlace está en «Mis Reservas»." : "Tu centro te enviará el enlace de la videollamada por el chat antes de la cita."}</p>}
            <Link href="/dashboard/patient" className={PRIMARY}>Ver mis citas</Link>
        </section>
    );

    if (therapyBalance <= 0) return (
        <section className={CARD}>
            <h2 className={H3}>No tienes {sessions.toLowerCase()} disponibles</h2>
            <p>Para agendar, tu centro debe recargar el saldo{viewing ? ` de ${viewing.name}` : ""}.</p>
            <RequestButton kind="recharge" label="Pedir recarga" done="Tu centro ya recibió el pedido." className={PRIMARY} />
            <CenterButtons center={center} />
        </section>
    );
    if (!list.data.length) return (
        <section className={CARD}>
            <h2 className={H3}>Todavía no tienes un profesional asignado</h2>
            <p>Tu centro debe asignarte uno antes de la primera cita.</p>
            <RequestButton kind="assign" label="Solicitar profesional" done="Tu centro ya recibió la solicitud." className={PRIMARY} />
            <CenterButtons center={center} />
        </section>
    );

    if (!doctor) return (
        <section className={CARD}>
            <h2 className="text-2xl font-semibold text-gray-900">{viewing ? `¿Con quién es la cita de ${viewing.name}?` : "¿Con quién quieres tu cita?"}</h2>
            {list.data.length > 4 && <div className="relative"><Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 mt-0.5 text-gray-600" /><input aria-label="Buscar profesional" placeholder="Buscar por nombre o especialidad" value={search} onChange={(e) => setSearch(e.target.value)} className={`${FIELD} !pl-10`} /></div>}
            <div className="grid sm:grid-cols-2 gap-3">
                {list.data.filter((d) => matches(search, d.name, d.specialty)).map((d) => (
                    <button key={d.id} type="button" onClick={() => router.push(`/dashboard/patient/book?con=${d.id}`)} className="min-h-20 p-4 rounded-2xl border border-gray-300 text-left hover:border-primary focus-visible:ring-2 focus-visible:ring-primary">
                        <span className="block text-lg font-semibold text-gray-900">{d.name}</span><span className="text-gray-700">{d.specialty}</span>
                    </button>
                ))}
            </div>
        </section>
    );

    return (
        <section className={CARD}>
            <h2 className="text-2xl font-semibold text-gray-900">Cita con {doctor.name}</h2>
            <div role="group" aria-label="Tipo de cita" className="grid grid-cols-2 gap-2">
                {(["IN_PERSON", "VIRTUAL"] as const).map((t) => <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)} className={type === t ? PRIMARY : SECONDARY}>{t === "VIRTUAL" ? <Video size={18} /> : <MapPin size={18} />}{t === "VIRTUAL" ? "Virtual" : "Presencial"}</button>)}
            </div>
            <label className={LABEL}>Día<input type="date" required min={clinicToday()} max={addDaysTo(clinicToday(), 90)} value={date} onChange={(e) => { setDate(e.target.value); setTime(""); }} className={FIELD} /></label>
            {date && (
                <div className="space-y-3">
                    <h3 className={`${H3} first-letter:uppercase`}>{dayName(date)}</h3>
                    {abroad && <p className="text-sm font-medium">Las horas son de Colombia.</p>}
                    {!slots ? <Loader2 className="animate-spin text-primary" aria-label="Cargando horarios" /> : slots.slots.length ? (
                        <div role="group" aria-label="Horarios" className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
                            {slots.slots.map((t) => <button key={t} type="button" aria-pressed={time === t} onClick={() => setTime(t)} className={`min-h-11 rounded-xl text-sm font-semibold whitespace-nowrap ${time === t ? "bg-primary text-white" : "bg-gray-100 text-gray-900"}`}>{time12(t)}</button>)}
                        </div>
                    ) : (
                        <>
                            <p>No hay horarios ese día.</p>
                            {slots.next ? <button type="button" onClick={() => { setDate(slots.next!); setTime(""); }} className={PRIMARY}>Ver el próximo cupo: {dayName(slots.next)}</button> : <p className="text-sm">{doctor.name} no tiene cupos en los próximos dos meses.</p>}
                            {waiting ? <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">Estás en la lista de espera de ese día.</p><button type="button" disabled={busy} onClick={() => wait(false)} className={SECONDARY}>Salir de la lista</button></div>
                                : <button type="button" disabled={busy} onClick={() => wait(true)} className={SECONDARY}>Entrar a la lista de espera</button>}
                        </>
                    )}
                </div>
            )}
            <button type="button" disabled={busy || !time} onClick={book} className={`${PRIMARY} w-full min-h-12`}>{busy && <Loader2 className="animate-spin" size={18} />}{time ? `Confirmar cita, ${time12(time)}` : "Elige una hora"}</button>
        </section>
    );
}

export default function BookAppointmentPage() {
    return (
        <div className="max-w-2xl space-y-4">
            <Link href="/dashboard/patient" className="min-h-11 inline-flex items-center gap-2 font-medium text-gray-700"><ArrowLeft size={18} />Mis citas</Link>
            <Suspense fallback={<Loader2 className="animate-spin text-primary" />}><Booking /></Suspense>
        </div>
    );
}
