"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { formatInTimeZone } from "date-fns-tz";
import { canCancelAppointment } from "@/lib/appointment-utils";
import { CLINIC_TIMEZONE } from "@/lib/timezone";
import { dayName, time12 } from "@/lib/voice/agenda";
import { errorText, FIELD, LABEL, PRIMARY, SECONDARY } from "./shared";

interface Appt { id: string; startTime: string; psychologistId: string; confirmedAt: string | null }

/** Confirmar, mover o cancelar desde el celular del paciente. */
export default function AppointmentActions({ appt, onDone, contact }: { appt: Appt; onDone: () => void; contact?: React.ReactNode }) {
    const [mode, setMode] = useState<"move" | "cancel" | null>(null);
    const [date, setDate] = useState("");
    const [slots, setSlots] = useState<string[] | null>(null);
    const [next, setNext] = useState<string | null>(null);
    const [time, setTime] = useState("");
    const [reason, setReason] = useState("");
    const [busy, setBusy] = useState(false);
    const free = canCancelAppointment(new Date(appt.startTime));

    useEffect(() => {
        if (!date) return;
        let current = true;
        axios.get(`/api/patient/availability/${appt.psychologistId}`, { params: { date } })
            .then((r) => { if (current) { setSlots(r.data.slots); setNext(r.data.next); } }).catch(() => { if (current) { setSlots([]); toast.error("No se pudieron cargar los horarios"); } });
        return () => { current = false; };
    }, [date, appt.psychologistId]);

    const send = async (body: object, ok: string) => {
        setBusy(true);
        try { await axios.patch(`/api/patient/appointments/${appt.id}`, body); toast.success(ok); setMode(null); onDone(); } catch (e) { toast.error(errorText(e)); }
        setBusy(false);
    };
    return (
        <div className="mt-4 border-t border-gray-200 pt-4 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
                {appt.confirmedAt ? <span className="min-h-11 inline-flex items-center px-4 rounded-xl bg-secondary/20 font-semibold text-gray-900">Asistencia confirmada</span>
                    : <button type="button" disabled={busy} onClick={() => send({ action: "confirm" }, "Asistencia confirmada")} className={PRIMARY}>Confirmar asistencia</button>}
                {free && <button type="button" aria-expanded={mode === "move"} onClick={() => setMode(mode === "move" ? null : "move")} className={SECONDARY}>Mover</button>}
                {free && <button type="button" aria-expanded={mode === "cancel"} onClick={() => setMode(mode === "cancel" ? null : "cancel")} className={SECONDARY}>Cancelar</button>}
            </div>
            {!free && <div className="space-y-2"><p className="text-sm text-gray-800">Faltan menos de 12 horas. Para cambiarla, avísale a tu centro:</p>{contact}</div>}
            {mode === "cancel" && (
                <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); send({ action: "cancel", reason }, "Cita cancelada. Te devolvimos la sesión."); }}>
                    <label className={LABEL}>Motivo (opcional)<input maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} className={FIELD} /></label>
                    <button type="submit" disabled={busy} className="min-h-11 px-5 rounded-xl bg-red-700 text-white font-semibold disabled:opacity-60">Cancelar mi cita</button>
                </form>
            )}
            {mode === "move" && (
                <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); send({ action: "move", date, time }, "Cita movida"); }}>
                    <label className={LABEL}>Nuevo día<input required type="date" min={formatInTimeZone(new Date(), CLINIC_TIMEZONE, "yyyy-MM-dd")} value={date} onChange={(e) => { setDate(e.target.value); setTime(""); setSlots(null); }} className={FIELD} /></label>
                    {date && (slots === null ? <p className="text-sm">Buscando horarios…</p> : slots.length === 0 ? <div className="space-y-2"><p className="text-sm">No hay horarios ese día.</p>{next && <button type="button" onClick={() => { setDate(next); setTime(""); setSlots(null); }} className={SECONDARY}>Ver el próximo cupo: {dayName(next)}</button>}</div> : (
                        <div className="flex flex-wrap gap-2" role="group" aria-label="Horarios">{slots.map((s) => <button key={s} type="button" aria-pressed={time === s} onClick={() => setTime(s)} className={`min-h-11 px-4 rounded-xl text-sm font-semibold ${time === s ? "bg-primary text-white" : "bg-gray-100 text-gray-800"}`}>{time12(s)}</button>)}</div>
                    ))}
                    <button type="submit" disabled={busy || !time} className={PRIMARY}>Mover mi cita</button>
                </form>
            )}
        </div>
    );
}
