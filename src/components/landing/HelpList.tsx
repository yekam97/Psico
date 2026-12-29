"use client";

import { useState } from "react";

const GUIDES: { who: string; q: string; a: string[] }[] = [
    { who: "Administrador", q: "¿Cómo creo un profesional o un paciente?", a: ["Abre Gestionar Usuarios y crea la cuenta con su rol.", "Al paciente asígnale su profesional: sin eso no puede agendar.", "Si es un niño o alguien sin correo, elige en «¿Quién maneja sus citas?» a su acudiente, que debe tener cuenta de paciente."] },
    { who: "Administrador", q: "¿Por qué un paciente no puede agendar?", a: ["Revisa que tenga un profesional asignado y saldo de sesiones.", "El profesional debe tener horario ese día. Lo ves y lo cambias con el botón «Horario» en Gestionar Usuarios."] },
    { who: "Administrador", q: "¿Cómo uso la agenda por voz?", a: ["Abre Agenda y toca Hablar.", "Di, por ejemplo, «agenda a Sofía mañana a las 3», «llegó Laura», «cancela la de las 11» o «mueve la cita de Laura para el jueves a las 4».", "Revisa lo que entendió y toca Confirmar cambios. Antes de eso no cambia nada."] },
    { who: "Administrador", q: "¿Cómo cambio el logo y los colores?", a: ["Abre Configuración. Ahí también pones cuántos consultorios tienes y el horario del centro."] },
    { who: "Administrador", q: "Cargué sesiones de más, ¿cómo las quito?", a: ["Abre Saldos y recargas, toca Recargar y escribe un número negativo, por ejemplo -9."] },
    { who: "Profesional", q: "¿Cómo registro una historia por voz?", a: ["Abre Mis Pacientes y entra al paciente.", "Toca Hablar y dicta el hallazgo: «caries oclusal en el 16», «ansiedad 4» o «dolor en la rodilla derecha 7».", "Revisa el dibujo y toca Guardar en la historia."] },
    { who: "Profesional", q: "¿Cómo configuro mi horario?", a: ["Abre Mi horario. Puedes poner dos jornadas el mismo día, bloquear vacaciones y elegir cuánto duran tus citas."] },
    { who: "Profesional", q: "¿Puedo borrar o corregir una nota?", a: ["Las notas no se borran. Puedes agregarles una aclaración o anularlas con un motivo; siguen visibles en la historia."] },
    { who: "Profesional", q: "¿Qué es la lista de espera?", a: ["Son los pacientes que buscaron cita contigo en un día sin espacios. Puedes ver su ficha y escribirles."] },
    { who: "Paciente", q: "¿Cómo pido una cita?", a: ["Abre Agendar Cita, elige el profesional, el tipo de cita, el día y la hora.", "Si el día está lleno, te mostramos el próximo cupo y puedes entrar a la lista de espera."] },
    { who: "Paciente", q: "¿Cómo confirmo, muevo o cancelo una cita?", a: ["Abre Mis Reservas y usa los botones de tu próxima cita.", "Puedes moverla o cancelarla hasta 12 horas antes. Al cancelar se te devuelve la sesión."] },
    { who: "Paciente", q: "¿Dónde veo mis fórmulas, presupuestos y consentimientos?", a: ["Abre Mi Salud. Ahí aceptas presupuestos, firmas consentimientos y descargas tus documentos.", "También puedes pedir copia de tu historia clínica."] },
    { who: "Profesional", q: "¿Cómo hago una fórmula o un certificado?", a: ["La primera vez, completa Datos legales con tu registro profesional y tu firma.", "En la ficha del paciente llena la pestaña Datos.", "Abre Documentos, elige el tipo y emítelo. Queda en PDF y el paciente lo ve en Mi Salud."] },
    { who: "Paciente", q: "¿Me recuerdan mi cita?", a: ["Sí. El día anterior recibes un mensaje en el chat de la plataforma, si tu centro lo tiene activo."] },
    { who: "Todos", q: "No aparece el botón Hablar", a: ["Tu navegador no admite dictado. Prueba en Chrome, o toca el campo de texto y usa el micrófono del teclado."] },
    { who: "Todos", q: "Olvidé mi contraseña", a: ["Pídele al administrador de tu centro que te ponga una nueva desde Gestionar Usuarios.", "Si eres el administrador, escríbenos desde el correo de tu cuenta."] },
];
const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export default function HelpList() {
    const [search, setSearch] = useState("");
    const words = plain(search).split(/\s+/).filter(Boolean);
    const list = GUIDES.filter((g) => words.every((w) => plain([g.who, g.q, ...g.a].join(" ")).includes(w)));
    return (
        <div className="space-y-4">
            <input id="help-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar en la ayuda" placeholder="Busca: agendar, voz, contraseña…"
                className="w-full min-h-12 rounded-2xl border border-gray-300 bg-gray-50 px-4 text-base outline-none focus:ring-2 focus:ring-primary" />
            {list.map((g) => (
                <details key={g.q} className="rounded-2xl border border-gray-200 px-5 py-3">
                    <summary className="cursor-pointer py-2 font-semibold">{g.q}<span className="ml-2 text-sm font-normal text-gray-600">{g.who}</span></summary>
                    <ol className="list-decimal space-y-2 py-2 pl-5 text-gray-800">{g.a.map((x) => <li key={x}>{x}</li>)}</ol>
                </details>
            ))}
            {list.length === 0 && <p className="py-6 text-center text-gray-700">No hay guías sobre «{search}». Escríbenos y te ayudamos.</p>}
        </div>
    );
}
