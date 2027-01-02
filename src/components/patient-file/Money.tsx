"use client";

import { useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { X } from "lucide-react";
import { pesos } from "@/lib/documents";
import { useDraft } from "@/components/voice/useDraft";
import { decodeTooth } from "@/lib/voice/parser";
import { CARD, ConfirmButton, day, errorText, FIELD, H3, LABEL, Loading, PRIMARY, SECONDARY, useApi } from "./shared";

interface Item { name: string; tooth: number | null; price: number }
interface Budget { id: string; status: string; items: Item[]; total: number; notes: string | null; authorName: string; createdAt: string; decidedBy: string | null; decidedAt: string | null }
interface Payment { id: string; amount: number; method: string; note: string | null; createdAt: string; voidedAt: string | null }
export interface Account { budgets: Budget[]; payments: Payment[]; accepted: number; paid: number; balance: number; priceList?: Record<string, number> }

/** Fila de un presupuesto sin enviar. El odontograma también agrega aquí. */
export interface BudgetRow { name: string; tooth: string; price: string }
export const budgetDraft = (patientId: string) => `presupuesto:${patientId}`;
const NO_ROWS: BudgetRow[] = [];

const STATUS: Record<string, string> = { SENT: "Esperando respuesta", ACCEPTED: "Aceptado", REJECTED: "Rechazado", VOID: "Anulado" };
const METHOD: Record<string, string> = { CASH: "Efectivo", CARD: "Tarjeta", TRANSFER: "Transferencia", OTHER: "Otro" };
const TODO = ["caries", "fractura", "extracción"]; // hallazgos que suelen necesitar tratamiento
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function Balance({ a }: { a: Account }) {
    return (
        <dl className="grid grid-cols-3 gap-2 text-center">
            {[["Aceptado", a.accepted], ["Pagado", a.paid], [a.balance < 0 ? "A favor" : "Debe", a.balance]].map(([l, v]) => (
                <div key={l} className="rounded-2xl bg-gray-100 dark:bg-gray-800 p-3"><dt className="text-sm">{l}</dt><dd className="text-base sm:text-lg font-bold break-words">{pesos(v as number)}</dd></div>
            ))}
        </dl>
    );
}

export function BudgetCard({ b, staff, onDone }: { b: Budget; staff: boolean; onDone: () => void }) {
    const [busy, setBusy] = useState(false);
    const decide = async (status: string) => {
        setBusy(true);
        try { await axios.patch(`/api/clinical-items/budgets/${b.id}`, { status }); } catch (e) { toast.error(errorText(e)); }
        setBusy(false); onDone();
    };
    return (
        <article className={`${CARD} ${b.status === "VOID" ? "opacity-70" : ""}`}>
            <div className="flex flex-wrap justify-between gap-2"><h3 className={H3}>Presupuesto del {day(b.createdAt)}</h3><span className="font-semibold">{STATUS[b.status]}</span></div>
            <ul className="divide-y divide-gray-200 dark:divide-gray-800">
                {b.items.map((i, n) => <li key={n} className="flex justify-between gap-3 py-2"><span className="min-w-0 break-words">{i.name}{i.tooth ? `, diente ${i.tooth}` : ""}</span><span>{pesos(i.price)}</span></li>)}
                <li className="flex justify-between py-2 font-bold"><span>Total</span><span>{pesos(b.total)}</span></li>
            </ul>
            {b.notes && <p>{b.notes}</p>}
            {b.decidedBy && b.status !== "SENT" && <p className="text-sm text-gray-600 dark:text-gray-400">{STATUS[b.status]} por {b.decidedBy}, {day(b.decidedAt!)}</p>}
            <div className="flex flex-wrap gap-2">
                {b.status === "SENT" && <button type="button" disabled={busy} onClick={() => decide("ACCEPTED")} className={PRIMARY}>{staff ? "Registrar que aceptó" : "Aceptar presupuesto"}</button>}
                {b.status === "SENT" && <ConfirmButton disabled={busy} label={staff ? "Registrar que rechazó" : "Rechazar"} confirm="¿Rechazar?" onConfirm={() => decide("REJECTED")} />}
                {staff && b.status !== "VOID" && <ConfirmButton disabled={busy} label="Anular" confirm="¿Anular presupuesto?" onConfirm={() => decide("VOID")} />}
            </div>
        </article>
    );
}

export default function Money({ patientId, dental, admin }: { patientId: string; dental: boolean; admin: boolean }) {
    const { data, failed, reload } = useApi<Account>(`/api/clinical/${patientId}/budgets`);
    const [items, setItems] = useDraft<BudgetRow[]>(budgetDraft(patientId), NO_ROWS, (v) => !v.length);
    const [notes, setNotes] = useState("");
    const [pay, setPay] = useState({ amount: "", method: "CASH", note: "" });
    const [busy, setBusy] = useState(false);
    if (!data) return <Loading failed={failed} retry={reload} />;
    const digits = (s: string) => s.replace(/\D/g, "");
    const set = (i: number, k: "name" | "tooth" | "price", v: string) => setItems((l) => l.map((x, n) => n === i ? { ...x, [k]: k === "name" ? v : digits(v) } : x));
    const total = items.reduce((s, i) => s + Number(i.price || 0), 0);

    const fromFindings = async () => {
        try {
            const { data: records } = await axios.get<{ toothNumber: number; procedure: string }[]>(`/api/professional/tooth-records/${patientId}`);
            // Del más reciente al más antiguo: lo último registrado en un diente manda
            const seen = new Set<string>(), healthy = new Set<number>(), found: BudgetRow[] = [];
            for (const r of records) {
                const f = decodeTooth(r.toothNumber, r.procedure);
                if (f.c === "sano") healthy.add(r.toothNumber);
                if (healthy.has(r.toothNumber) || !TODO.includes(f.c!) || seen.has(`${r.toothNumber}${f.c}`)) continue;
                seen.add(`${r.toothNumber}${f.c}`);
                found.push({ name: f.c === "caries" ? "Tratamiento de caries" : cap(f.c!), tooth: String(r.toothNumber), price: String(data.priceList?.[f.c!] ?? "") });
            }
            if (!found.length) return toast.info("No hay caries, fracturas ni extracciones registradas.");
            setItems((l) => [...l, ...found]);
        } catch { toast.error("No se pudieron leer los hallazgos."); }
    };
    const run = async (work: () => Promise<unknown>, ok: string, after: () => void) => {
        setBusy(true);
        try { await work(); after(); toast.success(ok); reload(); } catch (e) { toast.error(errorText(e)); }
        setBusy(false);
    };
    return (
        <div className="space-y-5">
            <Balance a={data} />
            <form className={CARD} onSubmit={(e) => { e.preventDefault(); run(() => axios.post(`/api/clinical/${patientId}/budgets`, { items: items.map((i) => ({ name: i.name, tooth: i.tooth ? Number(i.tooth) : null, price: i.price === "" ? NaN : Number(i.price) })), notes }), "Presupuesto enviado al paciente", () => { setItems([]); setNotes(""); }); }}>
                <h3 className={H3}>Nuevo presupuesto</h3>
                {items.map((i, n) => (
                    <div key={n} className="flex flex-wrap items-end gap-2 border-b border-gray-200 dark:border-gray-800 pb-3">
                        <label className={`${LABEL} basis-full sm:basis-0 grow`}>Concepto<input required maxLength={120} value={i.name} onChange={(e) => set(n, "name", e.target.value)} className={FIELD} /></label>
                        {dental && <label className={`${LABEL} w-20`}>Diente<input inputMode="numeric" maxLength={2} value={i.tooth} onChange={(e) => set(n, "tooth", e.target.value)} className={FIELD} /></label>}
                        <label className={`${LABEL} grow sm:grow-0 sm:w-36`}>Precio<input required inputMode="numeric" maxLength={9} value={i.price} onChange={(e) => set(n, "price", e.target.value)} className={FIELD} /></label>
                        <button type="button" onClick={() => setItems((l) => l.filter((_, x) => x !== n))} aria-label={`Quitar ${i.name || "concepto"}`} className="w-11 h-11 flex items-center justify-center"><X size={18} /></button>
                    </div>
                ))}
                <div className="flex flex-wrap gap-2">
                    {dental && <button type="button" onClick={fromFindings} className={SECONDARY}>Traer hallazgos del odontograma</button>}
                    <button type="button" onClick={() => setItems((l) => [...l, { name: "", tooth: "", price: "" }])} className={SECONDARY}>Agregar concepto</button>
                </div>
                {items.length > 0 && <>
                    <label className={LABEL}>Nota para el paciente (opcional)<input maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} className={FIELD} /></label>
                    <button type="submit" disabled={busy} className={PRIMARY}>Enviar por {pesos(total)}</button>
                </>}
            </form>
            {data.budgets.map((b) => <BudgetCard key={b.id} b={b} staff onDone={reload} />)}
            <section className={CARD}>
                <h3 className={H3}>Pagos recibidos</h3>
                {admin ? (
                    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); run(() => axios.post(`/api/clinical/${patientId}/payments`, { ...pay, amount: Number(pay.amount) }), "Pago registrado", () => setPay({ amount: "", method: "CASH", note: "" })); }}>
                        <label className={`${LABEL} grow`}>Valor<input required inputMode="numeric" maxLength={10} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: digits(e.target.value) })} className={FIELD} /></label>
                        <label className={`${LABEL} grow`}>Medio<select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })} className={FIELD}>{Object.entries(METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                        <label className={`${LABEL} basis-full sm:basis-0 grow`}>Nota (opcional)<input maxLength={200} value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} className={FIELD} /></label>
                        <button type="submit" disabled={busy || !pay.amount} className={PRIMARY}>Registrar pago</button>
                    </form>
                ) : <p>Los pagos los registra el administrador del centro.</p>}
                <ul className="divide-y divide-gray-200 dark:divide-gray-800">
                    {data.payments.map((p) => (
                        <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                            <span className={p.voidedAt ? "line-through opacity-70" : ""}><b>{pesos(p.amount)}</b> {METHOD[p.method]}, {day(p.createdAt)}{p.note && `. ${p.note}`}</span>
                            {p.voidedAt ? <span className="text-sm">Anulado</span> : admin && <ConfirmButton label="Anular" confirm="¿Anular pago?" onConfirm={() => run(() => axios.delete(`/api/clinical-items/payments/${p.id}`), "Pago anulado", () => { })} />}
                        </li>
                    ))}
                </ul>
            </section>
        </div>
    );
}
