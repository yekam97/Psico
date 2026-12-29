"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { isDentalSpecialty } from "@/lib/specialty";
import { knownAllergies } from "@/lib/people";
import { clinicToday } from "@/lib/timezone";
import { dayName, time12 } from "@/lib/voice/agenda";
import Consents from "./Consents";
import Details from "./Details";
import Documents from "./Documents";
import Images from "./Images";
import Money from "./Money";
import { CARD, errorText, FIELD, H3, LABEL, PRIMARY, SECONDARY, useApi } from "./shared";

const TABS = [["history", "Historia"], ["images", "Imágenes"], ["money", "Presupuesto y pagos"], ["documents", "Documentos"], ["consents", "Consentimientos"], ["details", "Datos"]] as const;

/** Agenda la próxima cita sin salir de la historia. */
function NextAppointment({ patientId, professionals, onDone }: { patientId: string; professionals: { id: string; name: string }[]; onDone: () => void }) {
    const [pro, setPro] = useState(professionals[0]?.id ?? "");
    const [date, setDate] = useState("");
    const [found, setFound] = useState<{ key: string; slots: string[]; next: string | null } | null>(null);
    const [time, setTime] = useState("");
    const [type, setType] = useState("IN_PERSON");
    const [busy, setBusy] = useState(false);
    const key = `${pro}|${date}`, now = found?.key === key ? found : null;
    useEffect(() => {
        if (!pro || !date) return;
        let live = true;
        axios.get(`/api/admin/availability/${pro}`, { params: { date } }).then((r) => { if (live) setFound({ ...r.data, key: `${pro}|${date}` }); }).catch((e) => { if (live) toast.error(errorText(e, "No se pudieron cargar los horarios.")); });
        return () => { live = false; };
    }, [pro, date]);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault(); setBusy(true);
        try { await axios.post("/api/admin/appointments", { patientId, psychologistId: pro, startTime: `${date}T${time}:00`, type }); toast.success(`Cita agendada: ${dayName(date)}, ${time12(time)}`); onDone(); } catch (err) { toast.error(errorText(err)); }
        setBusy(false);
    };
    return (
        <form onSubmit={submit} className={CARD}>
            <h3 className={H3}>Agendar la próxima cita</h3>
            <div className="grid sm:grid-cols-2 gap-3">
                {professionals.length > 1 && <label className={LABEL}>Profesional<select value={pro} onChange={(e) => { setPro(e.target.value); setTime(""); }} className={FIELD}>{professionals.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
                <label className={LABEL}>Día<input required type="date" min={clinicToday()} value={date} onChange={(e) => { setDate(e.target.value); setTime(""); }} className={FIELD} /></label>
                <label className={LABEL}>Tipo<select value={type} onChange={(e) => setType(e.target.value)} className={FIELD}><option value="IN_PERSON">Presencial</option><option value="VIRTUAL">Virtual</option></select></label>
            </div>
            {date && (!now ? <p className="text-sm">Buscando horarios…</p> : now.slots.length ? <div role="group" aria-label="Horarios" className="flex flex-wrap gap-2">{now.slots.map((s) => <button key={s} type="button" aria-pressed={time === s} onClick={() => setTime(s)} className={time === s ? PRIMARY : SECONDARY}>{time12(s)}</button>)}</div>
                : <div className="space-y-2"><p>No hay horarios ese día.</p>{now.next && <button type="button" onClick={() => { setDate(now.next!); setTime(""); }} className={SECONDARY}>Ver el próximo cupo: {dayName(now.next)}</button>}</div>)}
            <button type="submit" disabled={busy || !time} className={PRIMARY}>Agendar cita</button>
        </form>
    );
}

/** Ficha completa del paciente para el equipo del centro. `children` es la historia. */
export default function PatientFile({ patientId, patientName, specialty, admin = false, professionals = [], children }: {
    patientId: string; patientName: string; specialty?: string | null; admin?: boolean; professionals?: { id: string; name: string }[]; children: React.ReactNode;
}) {
    const [tab, setTab] = useState<(typeof TABS)[number][0]>("history");
    const [booking, setBooking] = useState(false);
    const { data: details, reload } = useApi<{ allergies: string | null }>(`/api/clinical/${patientId}/details`);
    const dental = isDentalSpecialty(specialty), allergies = knownAllergies(details?.allergies);
    return (
        <div className="space-y-6 min-w-0">
            {allergies && <p role="alert" className="rounded-2xl bg-red-800 px-5 py-4 font-semibold text-white break-words">Alergias: {allergies}</p>}
            {details && !details.allergies && <p className="text-sm text-gray-700">Alergias sin registrar. <button type="button" onClick={() => setTab("details")} className="min-h-11 font-semibold text-primary underline">Preguntar y anotar</button></p>}
            <div className="flex flex-wrap gap-2">
                <button type="button" aria-expanded={booking} onClick={() => setBooking(!booking)} className={SECONDARY}>Agendar próxima cita</button>
                <a href={`/api/clinical/${patientId}/history`} target="_blank" rel="noopener" className={SECONDARY}>Historia en PDF</a>
            </div>
            {booking && (professionals.length ? <NextAppointment patientId={patientId} professionals={professionals} onDone={() => setBooking(false)} /> : <p className={CARD}>Asigna primero un profesional a este paciente.</p>)}
            <div role="tablist" aria-label="Ficha del paciente" className="flex gap-2 overflow-x-auto pb-1">
                {TABS.map(([k, l]) => (
                    <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); reload(); }}
                        className={`shrink-0 min-h-11 px-4 rounded-xl text-sm font-semibold ${tab === k ? "bg-primary text-white" : "bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-800 dark:text-gray-200"}`}>{l}</button>
                ))}
            </div>
            {/* La historia queda montada: si no, al cambiar de pestaña se perdería lo dictado sin guardar */}
            <div hidden={tab !== "history"} className="space-y-8">{children}</div>
            {tab === "images" && <Images patientId={patientId} dental={dental} />}
            {tab === "money" && <Money patientId={patientId} dental={dental} admin={admin} />}
            {tab === "documents" && <Documents patientId={patientId} admin={admin} professionals={professionals} allergies={allergies} />}
            {tab === "consents" && <Consents patientId={patientId} patientName={patientName} staff />}
            {tab === "details" && <Details patientId={patientId} onSaved={reload} />}
        </div>
    );
}
