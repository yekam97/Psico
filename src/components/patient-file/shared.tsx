"use client";

import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Loader2 } from "lucide-react";
import { CLINIC_TIMEZONE } from "@/lib/timezone";

export const FIELD = "mt-1 w-full min-h-11 px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-base text-gray-900 dark:text-gray-100 outline-none focus:ring-2 focus:ring-primary";
export const PRIMARY = "min-h-11 px-5 rounded-xl bg-primary text-white font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60";
export const SECONDARY = "min-h-11 px-4 rounded-xl border border-gray-300 dark:border-gray-700 text-sm font-semibold text-gray-800 dark:text-gray-200 inline-flex items-center justify-center gap-2 disabled:opacity-60";
export const CARD = "bg-white dark:bg-[#1a1a1a] rounded-3xl border border-gray-200 dark:border-gray-800 p-5 md:p-6 space-y-4 text-gray-800 dark:text-gray-200";
export const LABEL = "block text-sm font-medium text-gray-800 dark:text-gray-200";
export const H3 = "text-lg font-semibold text-gray-900 dark:text-gray-100";

export const errorText = (e: unknown, fallback = "No se pudo guardar. Revisa tu conexión.") => (axios.isAxiosError(e) && e.response?.data?.error) || fallback;
export const day = (d: string, time = false) => new Date(d).toLocaleString("es-CO", { day: "numeric", month: "short", year: "numeric", ...(time ? { hour: "numeric", minute: "2-digit" } : {}), timeZone: CLINIC_TIMEZONE });

/** Lee una ruta de la API; `reload` la vuelve a pedir sin vaciar la pantalla. */
export function useApi<T>(url: string) {
    const [data, setData] = useState<T | null>(null);
    const [failed, setFailed] = useState(false);
    const reload = useCallback(async () => {
        try { setData((await axios.get<T>(url)).data); setFailed(false); } catch { setFailed(true); }
    }, [url]);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    useEffect(() => { reload(); }, [reload]);
    return { data, failed, reload };
}

export function Loading({ failed, retry }: { failed: boolean; retry: () => void }) {
    return failed
        ? <div className={CARD}><p>No se pudo cargar. <button type="button" onClick={retry} className="min-h-11 px-2 font-semibold text-primary dark:text-primary-light">Reintentar</button></p></div>
        : <div className="flex justify-center py-16"><Loader2 className="animate-spin text-primary" size={32} /></div>;
}

/** Botón que pide un segundo toque antes de una acción que no se deshace. */
export function ConfirmButton({ label, confirm, onConfirm, disabled }: { label: string; confirm: string; onConfirm: () => void; disabled?: boolean }) {
    const [armed, setArmed] = useState(false);
    useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
    return (
        <button type="button" disabled={disabled} onClick={() => { if (armed) onConfirm(); setArmed(!armed); }}
            className={`min-h-11 px-3 rounded-xl text-sm font-semibold disabled:opacity-60 ${armed ? "bg-red-700 text-white" : "text-gray-700 dark:text-gray-300"}`}>{armed ? confirm : label}</button>
    );
}
