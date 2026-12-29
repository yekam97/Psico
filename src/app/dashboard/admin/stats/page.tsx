"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { formatInTimeZone } from "date-fns-tz";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { pesos } from "@/lib/documents";
import { CLINIC_TIMEZONE } from "@/lib/timezone";

interface MonthStats {
    month: string; total: number; attended: number; virtual: number; newPatients: number; occupancy: number | null; income: number; payments: number;
    status: { completed: number; upcoming: number; unclosed: number; cancelled: number; noshow: number };
    weekdays: number[];
    professionals: { name: string; total: number; noshow: number }[];
}

const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const thisMonth = () => formatInTimeZone(new Date(), CLINIC_TIMEZONE, "yyyy-MM");
const shift = (month: string, n: number) => {
    const [y, m] = month.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};
const monthName = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString("es-CO", { month: "long", year: "numeric", timeZone: "UTC" });

function Bars({ rows }: { rows: { label: string; value: number; note?: string }[] }) {
    const max = Math.max(1, ...rows.map((r) => r.value));
    return (
        <ul className="space-y-3">
            {rows.map((r, i) => (
                <li key={i}>
                    <div className="flex justify-between gap-3 text-sm text-gray-800">
                        <span className="min-w-0 break-words">{r.label}{r.note && <span className="text-gray-600"> ({r.note})</span>}</span>
                        <span className="font-semibold">{r.value}</span>
                    </div>
                    <div className="mt-1 h-2.5 rounded-full bg-gray-100"><div className="h-full rounded-full bg-primary" style={{ width: `${(r.value / max) * 100}%` }} /></div>
                </li>
            ))}
        </ul>
    );
}

export default function AdminStatsPage() {
    const [month, setMonth] = useState(thisMonth);
    const [stats, setStats] = useState<MonthStats | null>(null);
    const [failed, setFailed] = useState(false);
    const shown = useRef(month);

    const load = useCallback(async (m: string) => {
        try {
            const { data } = await axios.get<MonthStats>("/api/admin/stats/month", { params: { month: m } });
            if (shown.current === m) setStats(data);
        } catch { if (shown.current === m) setFailed(true); }
    }, []);
    useEffect(() => { load(shown.current); }, [load]);

    const go = (m: string) => { shown.current = m; setMonth(m); setStats(null); setFailed(false); load(m); };

    const cards = stats && [
        { label: "Citas del mes", value: stats.attended, note: stats.attended ? `${stats.virtual} ${stats.virtual === 1 ? "virtual" : "virtuales"}, sin contar canceladas` : "Sin contar canceladas" },
        { label: "Ocupación", value: stats.occupancy === null ? "Sin dato" : `${stats.occupancy}%`, note: stats.occupancy === null ? "Ningún profesional ha configurado su horario" : "Horas agendadas frente al horario actual de los profesionales" },
        { label: "Inasistencias", value: stats.status.noshow, note: "Citas marcadas como «no asistió»" },
        { label: "Ingresos", value: pesos(stats.income), note: stats.payments === 1 ? "1 pago registrado, sin anulados" : `${stats.payments} pagos registrados, sin anulados` },
        { label: "Pacientes nuevos", value: stats.newPatients, note: "Creados en este mes" },
    ];

    return (
        <div className="max-w-5xl space-y-6 pb-20">
            <div className="flex flex-wrap items-center gap-3">
                <h2 className="grow text-2xl md:text-3xl font-semibold text-gray-900 first-letter:uppercase">{monthName(month)}</h2>
                <div className="flex gap-2">
                    <button type="button" onClick={() => go(shift(month, -1))} aria-label="Mes anterior" className="w-11 h-11 rounded-xl bg-white border border-gray-300 flex items-center justify-center text-gray-700"><ChevronLeft size={20} /></button>
                    <button type="button" onClick={() => go(shift(month, 1))} aria-label="Mes siguiente" className="w-11 h-11 rounded-xl bg-white border border-gray-300 flex items-center justify-center text-gray-700"><ChevronRight size={20} /></button>
                </div>
            </div>

            {failed ? (
                <div className="bg-white rounded-3xl border border-gray-200 p-8 text-center text-gray-700">No se pudieron cargar las estadísticas. <button type="button" onClick={() => go(month)} className="min-h-11 px-3 font-semibold text-primary">Reintentar</button></div>
            ) : !stats || !cards ? (
                <div className="flex justify-center py-24"><Loader2 className="animate-spin text-primary" size={36} /></div>
            ) : (
                <>
                    <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5">
                        {cards.map((c) => (
                            <div key={c.label} className="bg-white rounded-3xl border border-gray-200 p-4 md:p-6">
                                <dt className="text-sm text-gray-700">{c.label}</dt>
                                <dd className="mt-1 text-2xl md:text-3xl font-bold text-gray-900">{c.value}</dd>
                                <dd className="mt-1 text-sm text-gray-600">{c.note}</dd>
                            </div>
                        ))}
                    </dl>
                    {stats.total === 0 ? (
                        <p className="bg-white rounded-3xl border border-gray-200 p-8 text-center text-gray-700">No hay citas en este mes.</p>
                    ) : (
                        <div className="grid lg:grid-cols-2 gap-5">
                            <section className="bg-white rounded-3xl border border-gray-200 p-5 md:p-6 space-y-4">
                                <h3 className="text-lg font-semibold text-gray-900">Estado de las citas</h3>
                                <Bars rows={[
                                    { label: "Completadas", value: stats.status.completed },
                                    { label: "Próximas", value: stats.status.upcoming },
                                    { label: "Pasadas sin cerrar", value: stats.status.unclosed },
                                    { label: "No asistió", value: stats.status.noshow },
                                    { label: "Canceladas", value: stats.status.cancelled },
                                ]} />
                                {stats.status.unclosed > 0 && <p className="text-sm text-gray-600">Las pasadas sin cerrar ya ocurrieron y falta marcarlas como completadas o no asistió.</p>}
                            </section>
                            <section className="bg-white rounded-3xl border border-gray-200 p-5 md:p-6 space-y-4">
                                <h3 className="text-lg font-semibold text-gray-900">Citas por día de la semana</h3>
                                <Bars rows={[1, 2, 3, 4, 5, 6, 0].map((d) => ({ label: DAYS[d], value: stats.weekdays[d] }))} />
                            </section>
                            {stats.professionals.length > 0 && (
                                <section className="lg:col-span-2 bg-white rounded-3xl border border-gray-200 p-5 md:p-6 space-y-4">
                                    <h3 className="text-lg font-semibold text-gray-900">Citas por profesional</h3>
                                    <Bars rows={stats.professionals.map((p) => ({ label: p.name, value: p.total, note: p.noshow ? `${p.noshow} no ${p.noshow === 1 ? "asistió" : "asistieron"}` : undefined }))} />
                                </section>
                            )}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
