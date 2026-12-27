// Órdenes de recepción por voz: "agenda a Sofía mañana a las 3", "llegó Laura".
// Dos pasos, ambos sin efectos: `readOrder` entiende la frase y `resolveOrder`
// la cruza con los pacientes y citas reales. Si algo es ambiguo, devuelve
// opciones para elegir; nunca adivina entre dos personas.
import { nums, plain } from "./parser";
import { internationalPhone } from "../whatsapp";

export interface Person { id: string; name: string; email?: string }
export interface Patient extends Person { remaining: number; professionalIds: string[] }
export type Status = "SCHEDULED" | "COMPLETED" | "CANCELLED" | "NOSHOW";
export interface Appt {
    id: string; patientId: string; professionalId: string; patient: string; professional: string;
    start: string; end: string; // "HH:mm" en hora de la clínica
    status: Status; type: "IN_PERSON" | "VIRTUAL"; arrivedAt: string | null; phone?: string | null; confirmed?: boolean;
}
export interface Hours { professionalId: string; startTime: string; endTime: string }
export interface Day { date: string; appointments: Appt[]; patients: Patient[]; professionals: Person[]; hours: Hours[]; sessionsLabel: string }

type Verb = "book" | "cancel" | "arrive" | "done" | "noshow";
export interface Order { verb: Verb; date: string; time: string | null; who: string[]; pro: string[]; virtual: boolean; reason: string }
export type Action =
    | { k: "book"; date: string; time: string; patient: Patient; professional: Person; type: Appt["type"] }
    | { k: "cancel"; date: string; appt: Appt; reason: string }
    | { k: "arrive" | "done" | "noshow"; date: string; appt: Appt };
export type Choice = { label: string; detail?: string; action: Action };
export type Read = { order: Order } | { cmd: "save" | "undo" } | { goTo: string } | { error: string };
export type Resolved = { action: Action } | { question: string; choices: Choice[] } | { error: string };

const DAYS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const FILLER = new Set("a al la las el los de del para por favor un una cita citas turno sesion consulta senor senora don dona paciente ya hoy en y me se le ha esta aqui es que hora horas porfa".split(" "));

export const addDays = (date: string, n: number) => {
    const [y, m, d] = date.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
export const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const clock = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
export const time12 = (t: string) => {
    const h = Number(t.slice(0, 2));
    return `${h % 12 || 12}:${t.slice(3, 5)} ${h < 12 ? "a. m." : "p. m."}`;
};
export const dayName = (date: string) =>
    new Date(`${date}T12:00:00Z`).toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** Enlace de WhatsApp con el recordatorio escrito; null si el teléfono no sirve. */
export function whatsappLink(a: Appt, date: string): string | null {
    const phone = internationalPhone(a.phone);
    if (!phone) return null;
    const text = `Hola, ${a.patient}. Te recordamos tu cita con ${a.professional} el ${dayName(date)} a las ${time12(a.start)}. ¿Nos confirmas tu asistencia?`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

/** Busca una fecha en la frase y la quita. */
function takeDate(s: string, today: string, shown: string): { rest: string; date: string; found: boolean; error?: string } {
    let m: RegExpMatchArray | null;
    const out = (date: string, hit: string) => ({ rest: s.replace(hit, " "), date, found: true });
    if ((m = s.match(/\bpasado manana\b/))) return out(addDays(today, 2), m[0]);
    if ((m = s.match(/\bmanana\b/))) return out(addDays(today, 1), m[0]);
    if ((m = s.match(/\bhoy\b/))) return out(today, m[0]);
    if ((m = s.match(new RegExp(`\\b(?:el |del )?(?:(?:${DAYS.join("|")}) )?(\\d{1,2}) de (${MONTHS.join("|")})\\b`)))) {
        const month = MONTHS.indexOf(m[2]) + 1, day = Number(m[1]);
        let year = Number(today.slice(0, 4));
        const make = () => `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        if (make() < today) year++;
        if (addDays(make(), 0) !== make()) return { rest: s, date: shown, found: false, error: "Esa fecha no existe." };
        return out(make(), m[0]);
    }
    if ((m = s.match(new RegExp(`\\b(?:el |del |este |proximo )*(${DAYS.join("|")})\\b`)))) {
        const now = new Date(`${today}T12:00:00Z`).getUTCDay();
        return out(addDays(today, (DAYS.indexOf(m[1]) - now + 7) % 7 || 7), m[0]);
    }
    return { rest: s, date: shown, found: false };
}

/** Busca una hora en la frase y la quita. De 1 a 6 sin aclarar se entiende como tarde. */
function takeTime(s: string): { rest: string; time: string | null; error?: string } {
    if (/\bmediodia\b/.test(s)) return { rest: s.replace(/\b(al |a |del )?mediodia\b/, " "), time: "12:00" };
    const m = s.match(/\b(?:a |de )?las? (\d{1,2})(?: y (\d{1,2}|media|cuarto)| (menos cuarto)| (\d{2})(?! de))?(?: (?:de|en|por) la (manana|tarde|noche)| ?(am|pm))?\b/);
    if (!m) return { rest: s, time: null };
    let h = Number(m[1]);
    const word = m[2], min = word === "media" ? 30 : word === "cuarto" ? 15 : Number(word || m[4] || 0);
    const late = m[5] === "tarde" || m[5] === "noche" || m[6] === "pm", early = m[5] === "manana" || m[6] === "am";
    if (h > 23 || min > 59) return { rest: s, time: null, error: "Esa hora no existe." };
    if (late && h < 12) h += 12;
    else if (early && h === 12) h = 0;
    else if (!early && h > 0 && h < 7) h += 12;
    return { rest: s.replace(m[0], " "), time: clock(h * 60 + min - (m[3] ? 15 : 0)) };
}

export function readOrder(raw: string, today: string, shown: string): Read {
    // "3:30 p. m." -> "3 y 30 pm" antes de que los signos separen la frase
    const tidy = raw.replace(/\b([ap])\.?\s*m\b\.?/gi, "$1m").replace(/(\d):(\d\d)/g, "$1 y $2").replace(/\bla una\b/gi, "las 1");
    let s = nums(plain(tidy)).replace(/[ ,]+$/, "").replace(/^[ ,]+/, "");
    if (/^(guardar|guarda|confirmar|confirma|confirmo)( todo)?$/.test(s)) return { cmd: "save" };
    if (/^(deshacer|deshaz|borra eso)$/.test(s)) return { cmd: "undo" };
    if (/\b(mueve|mover|reprograma|reprogramar|cambia|cambiar|pasa|pasar|aplaza)\b/.test(s)) return { error: "Para mover una cita, cancélala y agenda la nueva hora." };

    if (/^(confirma|confirmar|confirmo)\b/.test(s)) return { error: "Todavía no manejo la confirmación de una cita por voz. No cambié nada." };

    let reason = "";
    const why = s.match(/\b(?:porque|motivo|debido a)\b[ ,]*(.+)$/);
    if (why) { reason = raw.match(/(?:porque|motivo|debido a)[\s,:]*(.+)$/i)?.[1].trim() ?? why[1]; s = s.slice(0, why.index); }

    const verb: Verb | null =
        /\b(cancela|cancelar|cancele|anula|anular)\b/.test(s) ? "cancel"
            : /\bno (ha )?(llego|llegado|vino|asistio|se presento)\b|\binasistencia\b/.test(s) ? "noshow"
                : /\b(llego|llegaron|ha llegado|ya esta)\b/.test(s) ? "arrive"
                    : /\b(termino|finalizo|completada|finaliza|salio)\b/.test(s) ? "done"
                        : /\b(agenda|agendar|agendame|agende|programa|programar|reserva|reservar|aparta|cita)\b/.test(s) ? "book" : null;
    if (verb === "noshow" && /\b(todavia|aun)\b/.test(s)) return { error: "Entendí que todavía no llega. No marqué nada." };
    if (verb !== "noshow" && verb !== null && /\bno (canceles?|agendes?|cancelar|agendar)\b/.test(s)) return { error: "Entendí que NO lo haga. No cambié nada." };

    const t = takeTime(s);
    if (t.error) return { error: t.error };
    const d = takeDate(t.rest.replace(/\b(de|en|por) la (manana|tarde|noche)\b/g, " "), today, shown);
    if (d.error) return { error: d.error };
    if (!verb) {
        if (d.found && !t.time) return { goTo: d.date };
        return { error: `No entendí «${raw.trim()}». No cambié nada.` };
    }
    let rest = d.rest.replace(/\bno (ha )?(llego|llegado|vino|asistio|se presento)\b/g, " ")
        .replace(/\b(cancela|cancelar|cancele|anula|anular|inasistencia|llego|llegaron|ha llegado|ya esta|termino|finalizo|completada|finaliza|salio|agenda|agendar|agendame|agende|programa|programar|reserva|reservar|aparta)\b/g, " ");
    const virtual = /\bvirtual|\bvideollamada\b|\ben linea\b/.test(rest);
    rest = rest.replace(/\b(virtual(mente)?|videollamada|en linea|presencial)\b/g, " ");
    const words = (x: string) => x.split(/[ ,]+/).filter((w) => w && !FILLER.has(w));
    if (verb === "book" && d.found && !t.time && !words(rest).length) return { goTo: d.date };
    const [who, ...withPro] = rest.split(/\bcon\b/);
    const pro = words(withPro.join(" ")).filter((w) => !/^(doctora?|dra?|psicolog[oa]|odontolog[oa]|licenciad[oa]|profesional)$/.test(w));
    return { order: { verb, date: d.date, time: t.time, who: words(who), pro, virtual, reason } };
}

/** Igual, o con una letra distinta si la palabra es larga (Gomes / Gómez). */
function near(a: string, b: string): boolean {
    if (a === b) return true;
    if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    const rest = (x: string, n: number) => x.slice(i + n);
    return rest(a, 1) === rest(b, 1) || rest(a, 1) === rest(b, 0) || rest(a, 0) === rest(b, 1);
}
/** Todas las palabras dichas deben estar en el nombre; las coincidencias exactas ganan. */
function find<T>(list: T[], query: string[], name: (x: T) => string): T[] {
    const words = (x: T) => plain(name(x)).split(/[ ,]+/);
    const exact = list.filter((x) => query.every((q) => words(x).includes(q)));
    return exact.length ? exact : list.filter((x) => query.every((q) => words(x).some((w) => near(q, w))));
}

export function describeAction(a: Action): string {
    if (a.k === "book") return `Agendar a ${a.patient.name} con ${a.professional.name}, ${dayName(a.date)}, ${time12(a.time)}${a.type === "VIRTUAL" ? ", virtual" : ""}`;
    const what = { cancel: "Cancelar la cita de", arrive: "Llegó", done: "Terminó la cita de", noshow: "No asistió" }[a.k];
    return `${what} ${a.appt.patient}, ${dayName(a.date)}, ${time12(a.appt.start)}`;
}

export function resolveOrder(o: Order, day: Day, now: { date: string; time: string }): Resolved {
    if (o.verb === "book") return resolveBooking(o, day, now);
    let list = day.appointments.filter((a) => a.status === "SCHEDULED");
    if (o.verb === "arrive") list = list.filter((a) => !a.arrivedAt);
    if (o.time) list = list.filter((a) => a.start === o.time);
    if (o.who.length) list = find(list, o.who, (a) => a.patient);
    if (o.pro.length) list = find(list, o.pro, (a) => a.professional);
    if (!o.time && !o.who.length) return { error: "¿De quién? Di el nombre o la hora de la cita." };
    if (o.verb !== "cancel" && o.date > now.date) return { error: "Esa cita todavía no es hoy." };
    const make = (appt: Appt): Action => o.verb === "cancel" ? { k: "cancel", date: o.date, appt, reason: o.reason } : { k: o.verb as "arrive", date: o.date, appt };
    if (!list.length) return { error: `No hay una cita pendiente ${o.who.length ? `de «${o.who.join(" ")}» ` : ""}${o.time ? `a las ${time12(o.time)} ` : ""}el ${dayName(o.date)}.` };
    if (list.length === 1) return { action: make(list[0]) };
    return { question: "Hay varias citas. ¿Cuál es?", choices: list.map((a) => ({ label: `${time12(a.start)}, ${a.patient}`, detail: a.professional, action: make(a) })) };
}

function resolveBooking(o: Order, day: Day, now: { date: string; time: string }): Resolved {
    if (!o.who.length) return { error: "¿Para quién es la cita?" };
    if (!o.time) return { error: "¿A qué hora?" };
    if (o.date < now.date || (o.date === now.date && o.time <= now.time)) return { error: `Las ${time12(o.time)} del ${dayName(o.date)} ya pasaron.` };
    const patients = find(day.patients, o.who, (p) => p.name);
    if (!patients.length) return { error: `No encuentro al paciente «${o.who.join(" ")}». Revisa el nombre o créalo en Gestionar Usuarios.` };
    const pros = o.pro.length ? find(day.professionals, o.pro, (p) => p.name) : null;
    if (pros && !pros.length) return { error: `No encuentro al profesional «${o.pro.join(" ")}».` };
    const choices: Choice[] = patients.flatMap((patient) => {
        const mine = pros ?? day.professionals.filter((p) => patient.professionalIds.includes(p.id));
        const options = mine.length ? mine : day.professionals;
        return options.map((professional) => ({
            label: patients.length > 1 ? patient.name : professional.name,
            detail: patients.length > 1 ? [patient.email, professional.name].filter(Boolean).join(", ") : undefined,
            action: { k: "book" as const, date: o.date, time: o.time!, patient, professional, type: o.virtual ? "VIRTUAL" as const : "IN_PERSON" as const },
        }));
    });
    if (!choices.length) return { error: "No hay profesionales creados todavía." };
    if (patients.length === 1 && patients[0].remaining <= 0) return { error: `${patients[0].name} no tiene saldo de ${day.sessionsLabel.toLowerCase()}. Asígnale saldo antes de agendar.` };
    if (choices.length === 1) return { action: choices[0].action };
    return { question: patients.length > 1 ? "Hay más de un paciente con ese nombre. ¿Cuál es?" : `¿Con quién agendo a ${patients[0].name}?`, choices };
}

/** Avisos antes de confirmar una cita nueva. El servidor vuelve a validar al guardar. */
export function warnings(a: Action, day: Day): string[] {
    if (a.k !== "book" || day.date !== a.date) return [];
    const start = minutes(a.time), end = start + 60, out: string[] = [];
    const clash = day.appointments.find((x) => x.status === "SCHEDULED" && x.professionalId === a.professional.id && minutes(x.start) < end && minutes(x.end) > start);
    if (clash) out.push(`${a.professional.name} ya atiende a ${clash.patient} a las ${time12(clash.start)}`);
    if (!day.hours.some((h) => h.professionalId === a.professional.id && minutes(h.startTime) <= start && minutes(h.endTime) >= end)) out.push(`Está fuera del horario de ${a.professional.name}.`);
    if (!a.patient.professionalIds.includes(a.professional.id)) out.push(`${a.professional.name} no está asignado a este paciente.`);
    return out;
}
