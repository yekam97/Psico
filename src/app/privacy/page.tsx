import type { Metadata } from "next";
import Link from "next/link";
import Logo from "@/components/Logo";

export const metadata: Metadata = { title: "Términos y política de datos | HealthSaaS" };
const EMAIL = "yeisongamba97@gmail.com", PHONE = "+57 317 524 4453";

function Part({ title, children }: { title: string; children: React.ReactNode }) {
    return <section className="space-y-3"><h2 className="text-xl font-semibold text-gray-900">{title}</h2>{children}</section>;
}

export default function PrivacyPage() {
    return (
        <div className="min-h-screen bg-white text-gray-800">
            <nav className="flex items-center justify-between px-5 md:px-16 py-5 border-b border-gray-200">
                <Logo brandSubtitle="Gestión de Centros" />
                <Link href="/" className="min-h-11 inline-flex items-center font-semibold text-primary">Inicio</Link>
            </nav>
            <main className="max-w-3xl mx-auto px-5 py-10 space-y-8 leading-relaxed [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5">
                <header className="space-y-2">
                    <h1 className="text-3xl md:text-4xl font-semibold text-gray-900">Términos y política de datos</h1>
                    <p className="text-gray-700">Vigente desde el 28 de diciembre de 2026.</p>
                </header>
                <Part title="Quién responde por tus datos">
                    <p>El centro de salud que te atiende es el responsable de tus datos y de tu historia clínica: decide qué se registra y para qué. HealthSaaS es la plataforma que los guarda y los procesa por encargo del centro.</p>
                    <p>Los datos de contacto de tu centro están en tu inicio, dentro de la aplicación. Para asuntos de la plataforma: <a href={`mailto:${EMAIL}`} className="font-semibold text-primary underline">{EMAIL}</a> o {PHONE}.</p>
                </Part>
                <Part title="Qué datos se usan y para qué">
                    <ul>
                        <li>Identificación y contacto: para crear tu cuenta, agendar y enviarte recordatorios.</li>
                        <li>Datos de salud, que son sensibles: para prestarte la atención y llevar tu historia clínica.</li>
                        <li>Presupuestos y pagos: para llevar las cuentas con tu centro.</li>
                    </ul>
                    <p>No estás obligado a autorizar el uso de datos sensibles, pero sin ellos el centro puede no estar en condiciones de atenderte. Si dictas por voz, tu navegador puede enviar el audio a su proveedor para convertirlo en texto.</p>
                </Part>
                <Part title="Quién puede verlos">
                    <p>Tu historia la ven los profesionales que tienes asignados y la administración de tu centro. Otros centros no tienen acceso. Los datos viajan cifrados entre tu dispositivo y la plataforma.</p>
                </Part>
                <Part title="Uso de inteligencia artificial">
                    <p>Cuando recepción escribe o dicta una orden de agenda que la aplicación no entiende, puede consultar a Gemini, un servicio de Google que puede procesarla fuera de Colombia. Antes se quitan los nombres, los teléfonos, los documentos y el motivo de la cita. Google puede usar esas frases para mejorar sus productos.</p>
                    <p>La historia clínica, las notas, las fórmulas y las imágenes no se envían a la inteligencia artificial.</p>
                </Part>
                <Part title="Tus derechos">
                    <ul>
                        <li>Conocer, actualizar y corregir tus datos.</li>
                        <li>Pedir prueba de la autorización que diste y saber qué uso se les ha dado.</li>
                        <li>Pedir que se eliminen o retirar tu autorización, cuando la ley no obligue a conservarlos.</li>
                        <li>Pedir copia de tu historia clínica.</li>
                        <li>Presentar una queja ante la Superintendencia de Industria y Comercio.</li>
                    </ul>
                </Part>
                <Part title="Cómo ejercerlos">
                    <p>Entra a la aplicación, abre <strong>Mi Salud</strong> y usa los botones de «Historia clínica y privacidad»: la solicitud llega a la administración de tu centro. También puedes escribirle al centro o al correo de esta página. Los datos de un menor los maneja su representante.</p>
                </Part>
                <Part title="Cuánto tiempo se conservan">
                    <p>La historia clínica se guarda al menos quince años desde la última atención, como pide la Resolución 839 de 2017 del Ministerio de Salud. Por eso no se borra aunque pidas eliminar otros datos. Lo demás se conserva mientras tengas relación con tu centro o la ley lo exija.</p>
                </Part>
                <Part title="Citas y uso del servicio">
                    <ul>
                        <li>Puedes mover o cancelar una cita hasta 12 horas antes. Después, avísale directamente a tu centro.</li>
                        <li>Cuida tu cuenta y no la compartas.</li>
                        <li>La plataforma no atiende urgencias. Si estás en peligro, llama al 123 o ve a un servicio de urgencias.</li>
                    </ul>
                </Part>
            </main>
        </div>
    );
}
