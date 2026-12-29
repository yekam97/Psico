"use client";

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Logo from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Lock, Mail, Loader2 } from "lucide-react";

export default function LoginPage() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const router = useRouter();
    const [ended, setEnded] = useState(false);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    useEffect(() => { setEnded(new URLSearchParams(window.location.search).get("sesion") === "terminada"); }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError("");

        try {
            const res = await signIn("credentials", {
                email,
                password,
                redirect: false,
            });

            if (res?.error === "NO_PORTAL_ACCESS") {
                setError("Esta cuenta no tiene acceso al portal. Contacta a tu centro de salud para más información.");
            } else if (res?.error) {
                setError("Credenciales inválidas. Por favor intente de nuevo.");
            } else {
                router.push("/dashboard");
            }
        } catch (err) {
            setError("No hay conexión. Revisa tu señal e inténtalo de nuevo.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 px-4">
            <div className="absolute top-4 right-4">
                <ThemeToggle />
            </div>
            <div className="max-w-md w-full bg-white dark:bg-gray-800 p-10 rounded-[2.5rem] shadow-xl border border-gray-200 dark:border-gray-700">
                <div className="text-center mb-10 space-y-4">
                    <Logo className="justify-center" />
                    <h2 className="text-3xl font-light text-primary dark:text-primary-light">Bienvenido de nuevo</h2>
                    <p className="text-gray-600 dark:text-gray-300 mt-2">Ingrese sus credenciales para continuar</p>
                </div>

                {error && (
                    <div className="bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-700 p-4 rounded-2xl mb-6 text-sm">
                        {error}
                    </div>
                )}

                {ended && !error && <p role="status" className="mb-6 rounded-xl bg-gray-100 dark:bg-gray-700 px-4 py-3 text-sm font-medium text-gray-900 dark:text-gray-100">Tu sesión terminó. Entra de nuevo para seguir.</p>}

                <form onSubmit={handleSubmit} className="space-y-6">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-2">Correo Electrónico</label>
                        <div className="relative">
                            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600 dark:text-gray-400 w-5 h-5" />
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="w-full pl-12 pr-4 py-4 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-gray-900 dark:text-gray-100 placeholder:text-gray-500 dark:placeholder:text-gray-400"
                                placeholder="ejemplo@correo.com"
                                required
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-2">Contraseña</label>
                        <div className="relative">
                            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600 dark:text-gray-400 w-5 h-5" />
                            <input
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full pl-12 pr-4 py-4 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-gray-900 dark:text-gray-100 placeholder:text-gray-500 dark:placeholder:text-gray-400"
                                placeholder="••••••••"
                                required
                            />
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-primary text-white py-4 rounded-2xl font-bold shadow-lg hover:bg-primary-dark transition-all flex items-center justify-center gap-2"
                    >
                        {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Iniciar Sesión"}
                    </button>
                </form>

                <p className="text-center mt-8 text-gray-600 dark:text-gray-400 text-xs">
                    Si eres paciente o profesional, tu centro crea tu cuenta.
                </p>
                <p className="text-center mt-2 text-sm text-gray-700 dark:text-gray-300">
                    ¿Tienes un centro? <Link href="/registro" className="font-semibold text-primary dark:text-primary-light">Créalo gratis</Link> · <Link href="/ayuda" className="font-semibold text-primary dark:text-primary-light">Ayuda</Link>
                </p>
            </div>
        </div>
    );
}
