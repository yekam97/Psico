import type { Metadata } from "next";
import Link from "next/link";
import Logo from "@/components/Logo";
import HelpList from "@/components/landing/HelpList";

export const metadata: Metadata = { title: "Centro de ayuda — HealthSaaS" };

export default function HelpPage() {
    return (
        <div className="min-h-screen bg-white text-gray-900">
            <nav className="flex items-center justify-between px-5 md:px-16 py-5 border-b border-gray-200">
                <Logo brandSubtitle="Centro de ayuda" />
                <Link href="/login" className="min-h-11 flex items-center rounded-xl bg-primary px-5 font-semibold text-white">Ingresar</Link>
            </nav>
            <main className="mx-auto max-w-3xl px-5 py-10 space-y-8">
                <div>
                    <h1 className="text-3xl md:text-4xl font-semibold">¿En qué te ayudamos?</h1>
                    <p className="mt-2 text-gray-700">Las guías están disponibles las 24 horas, todos los días.</p>
                </div>
                <HelpList />
                <section className="rounded-3xl bg-primary p-6 md:p-8 text-white">
                    <h2 className="text-xl font-semibold">¿No encontraste la respuesta?</h2>
                    <p className="mt-2 text-white/90">Escríbele a nuestro equipo a cualquier hora. Te responde una persona.</p>
                    <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 font-semibold">
                        <a className="min-h-11 flex items-center underline" href="mailto:yeisongamba97@gmail.com">yeisongamba97@gmail.com</a>
                        <a className="min-h-11 flex items-center underline" href="tel:+573175244453">+57 317 524 4453</a>
                    </div>
                </section>
            </main>
        </div>
    );
}
