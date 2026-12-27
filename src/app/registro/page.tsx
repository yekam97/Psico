"use client";

import { useState } from "react";
import axios from "axios";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import Logo from "@/components/Logo";
import { SPECIALTIES, SPECIALTY_LABELS } from "@/lib/specialty";

const FIELD = "mt-2 w-full min-h-12 px-4 rounded-2xl bg-gray-50 border border-gray-300 text-base text-gray-900 outline-none focus:ring-2 focus:ring-primary";

export default function RegisterPage() {
    const router = useRouter();
    const [form, setForm] = useState({ companyName: "", specialty: "", adminName: "", email: "", password: "", website: "" });
    const [accepted, setAccepted] = useState(false);
    const [error, setError] = useState("");
    const [sending, setSending] = useState(false);
    const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSending(true); setError("");
        try {
            await axios.post("/api/register", { ...form, accepted });
        } catch (err) {
            setError((axios.isAxiosError(err) && err.response?.data?.error) || "No se pudo crear el centro. Revisa tu conexión.");
            setSending(false);
            return;
        }
        // El centro ya existe: si el ingreso automático falla, entra por el login.
        const res = await signIn("credentials", { email: form.email.trim().toLowerCase(), password: form.password, redirect: false }).catch(() => null);
        router.push(res && !res.error ? "/dashboard" : "/login");
    };

    return (
        <main className="min-h-screen bg-gray-50 px-4 py-10 flex justify-center">
            <div className="w-full max-w-md bg-white rounded-3xl border border-gray-200 shadow-xl p-6 md:p-10 h-fit">
                <Logo className="justify-center" brandSubtitle="Gestión de Centros" />
                <h1 className="mt-6 text-3xl font-semibold text-gray-900 text-center">Crea tu centro gratis</h1>
                <p className="mt-2 text-gray-700 text-center">Un profesional y hasta 20 pacientes, sin tarjeta.</p>
                <form onSubmit={submit} className="mt-8 space-y-5">
                    <label className="block text-sm font-medium text-gray-800">Nombre del centro
                        <input id="companyName" required maxLength={80} autoComplete="organization" value={form.companyName} onChange={set("companyName")} className={FIELD} /></label>
                    <label className="block text-sm font-medium text-gray-800">Especialidad
                        <select id="specialty" required value={form.specialty} onChange={set("specialty")} className={FIELD}>
                            <option value="" disabled>Elige una</option>
                            {SPECIALTIES.map((s) => <option key={s} value={s}>{SPECIALTY_LABELS[s]}</option>)}
                        </select></label>
                    <label className="block text-sm font-medium text-gray-800">Tu nombre
                        <input id="adminName" required maxLength={80} autoComplete="name" value={form.adminName} onChange={set("adminName")} className={FIELD} /></label>
                    <label className="block text-sm font-medium text-gray-800">Correo
                        <input id="email" type="email" required maxLength={200} autoComplete="email" value={form.email} onChange={set("email")} className={FIELD} /></label>
                    <label className="block text-sm font-medium text-gray-800">Contraseña
                        <input id="password" type="password" required minLength={10} maxLength={72} autoComplete="new-password" value={form.password} onChange={set("password")} className={FIELD} />
                        <span className="mt-1 block font-normal text-gray-600">Mínimo 10 caracteres</span></label>
                    <div className="hidden" aria-hidden="true"><input tabIndex={-1} autoComplete="off" name="website" value={form.website} onChange={set("website")} /></div>
                    <label className="flex gap-3 text-sm text-gray-800">
                        <input id="accepted" type="checkbox" required checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5 w-5 h-5 shrink-0" />
                        <span>Acepto los <Link href="/privacy" target="_blank" className="font-semibold text-primary underline">términos y la política de datos</Link>.</span>
                    </label>
                    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
                    <button type="submit" disabled={sending} className="w-full min-h-12 rounded-2xl bg-primary text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60">
                        {sending && <Loader2 className="animate-spin" size={20} />}Crear mi centro
                    </button>
                </form>
                <p className="mt-6 text-center text-sm text-gray-700">¿Ya tienes cuenta? <Link href="/login" className="font-semibold text-primary">Inicia sesión</Link></p>
            </div>
        </main>
    );
}
