"use client";

import { useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { ImagePlus, Loader2 } from "lucide-react";
import { CARD, ConfirmButton, day, errorText, FIELD, H3, LABEL, Loading, PRIMARY, SECONDARY, useApi } from "./shared";

interface Item { id: string; kind: string; toothNumber: number | null; caption: string | null; authorName: string; createdAt: string }

/** Reduce la foto en el navegador: sube más rápido y quita los datos de ubicación. */
async function shrink(file: File): Promise<string> {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    for (const [side, quality] of [[2000, 0.88], [1600, 0.8], [1200, 0.72]] as const) {
        const k = Math.min(1, side / Math.max(bitmap.width, bitmap.height)), c = document.createElement("canvas");
        c.width = Math.round(bitmap.width * k); c.height = Math.round(bitmap.height * k);
        const g = c.getContext("2d")!;
        g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bitmap, 0, 0, c.width, c.height);
        const data = c.toDataURL("image/jpeg", quality).split(",")[1];
        if (data.length < 3_800_000) return data;
    }
    throw new Error("too big");
}

export function Gallery({ items, onVoid }: { items: Item[]; onVoid?: (id: string) => void }) {
    const [open, setOpen] = useState<Item | null>(null);
    const name = (i: Item) => `${i.kind === "XRAY" ? "Radiografía" : "Foto"}${i.toothNumber ? `, diente ${i.toothNumber}` : ""}`;
    return (
        <>
            {open && (
                <div className="rounded-2xl bg-black p-2 text-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/clinical-items/images/${open.id}`} alt={open.caption || name(open)} className="mx-auto max-h-[70vh] w-auto max-w-full" />
                    <div className="flex items-center justify-between gap-3 p-2 text-sm"><span>{name(open)}{open.caption && `: ${open.caption}`}</span><button type="button" onClick={() => setOpen(null)} className="min-h-11 px-3 font-semibold">Cerrar</button></div>
                </div>
            )}
            <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {items.map((i) => (
                    <li key={i.id} className="overflow-hidden rounded-2xl border border-gray-200 dark:border-gray-800">
                        <button type="button" onClick={() => setOpen(i)} aria-label={`Ampliar ${name(i)}`} className="block w-full bg-black">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={`/api/clinical-items/images/${i.id}`} alt="" loading="lazy" className="h-32 w-full object-contain" />
                        </button>
                        <div className="p-2 text-sm">
                            <p className="font-semibold">{name(i)}</p>
                            {i.caption && <p className="break-words">{i.caption}</p>}
                            <p className="text-gray-600 dark:text-gray-400">{day(i.createdAt)}, {i.authorName}</p>
                            {onVoid && <ConfirmButton label="Anular" confirm="¿Anular imagen?" onConfirm={() => onVoid(i.id)} />}
                        </div>
                    </li>
                ))}
            </ul>
        </>
    );
}

/** Imágenes de un diente, dentro del odontograma. */
export function ToothImages({ patientId, tooth }: { patientId: string; tooth: number }) {
    const { data } = useApi<Item[]>(`/api/clinical/${patientId}/images`);
    const items = data?.filter((i) => i.toothNumber === tooth) ?? [];
    return items.length ? <Gallery items={items} /> : null;
}

export default function Images({ patientId, dental }: { patientId: string; dental: boolean }) {
    const url = `/api/clinical/${patientId}/images`;
    const { data, failed, reload } = useApi<Item[]>(url);
    const [file, setFile] = useState<File | null>(null);
    const [form, setForm] = useState({ kind: dental ? "XRAY" : "PHOTO", tooth: "", caption: "" });
    const [sending, setSending] = useState(false);

    const upload = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!file) return;
        setSending(true);
        try {
            const image = await shrink(file).catch(() => { throw new Error("read"); });
            await axios.post(url, { data: image, kind: form.kind, toothNumber: form.tooth ? Number(form.tooth) : null, caption: form.caption });
            setFile(null); setForm((f) => ({ ...f, tooth: "", caption: "" }));
            toast.success("Imagen guardada");
            reload();
        } catch (err) {
            toast.error(err instanceof Error && err.message === "read" ? "No se pudo leer la imagen. Usa JPG o PNG." : errorText(err));
        } finally { setSending(false); }
    };
    const remove = async (id: string) => { try { await axios.delete(`/api/clinical-items/images/${id}`); reload(); } catch (err) { toast.error(errorText(err)); } };

    if (!data) return <Loading failed={failed} retry={reload} />;
    return (
        <div className="space-y-5">
            <form onSubmit={upload} className={CARD}>
                <h3 className={H3}>Agregar imagen</h3>
                <label className={`${SECONDARY} w-full cursor-pointer`}><ImagePlus size={18} /><span className="truncate">{file ? file.name : "Tomar foto o elegir archivo"}</span>
                    <input type="file" accept="image/*" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }} /></label>
                <div className="grid sm:grid-cols-3 gap-3">
                    <label className={LABEL}>Tipo<select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} className={FIELD}><option value="XRAY">Radiografía</option><option value="PHOTO">Foto</option></select></label>
                    {dental && <label className={LABEL}>Diente (opcional)<input inputMode="numeric" maxLength={2} placeholder="36" value={form.tooth} onChange={(e) => setForm({ ...form, tooth: e.target.value.replace(/\D/g, "") })} className={FIELD} /></label>}
                    <label className={LABEL}>Nota (opcional)<input maxLength={200} value={form.caption} onChange={(e) => setForm({ ...form, caption: e.target.value })} className={FIELD} /></label>
                </div>
                <button type="submit" disabled={!file || sending} className={PRIMARY}>{sending && <Loader2 size={18} className="animate-spin" />}Guardar imagen</button>
            </form>
            {data.length ? <Gallery items={data} onVoid={remove} /> : <p className={CARD}>Aún no hay imágenes.</p>}
        </div>
    );
}
