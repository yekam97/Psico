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
export interface Professional extends Person { minutes?: number }
export interface Hours { professionalId: string; startTime: string; endTime: string }
export interface Day { date: string; ai?: boolean; appointments: Appt[]; patients: Patient[]; professionals: Professional[]; upcoming?: (Appt & { date: string })[]; hours: Hours[]; sessionsLabel: string }

type Verb = "book" | "move" | "cancel" | "arrive" | "done" | "noshow";
export interface Order { verb: Verb; date: string; time: string | null; who: string[]; pro: string[]; virtual: boolean; reason: string; toDate?: string; toTime?: string | null; dated?: boolean }
export type Action =
    | { k: "book"; date: string; time: string; patient: Patient; professional: Person; type: Appt["type"] }
    | { k: "cancel"; date: string; appt: Appt; reason: string }
    | { k: "move"; date: string; appt: Appt; toDate: string; toTime: string }
    | { k: "arrive" | "done" | "noshow" | "reopen"; date: string; appt: Appt };
export type Choice = { label: string; detail?: string; action: Action };
export type Read = { order: Order } | { cmd: "save" | "undo" } | { goTo: string } | { error: string };
export type Resolved = { action: Action } | { question: string; choices: Choice[] } | { error: string; recharge?: string };

const DAYS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const FILLER = new Set("a al la las el los de del para por favor un una cita citas turno sesion consulta senor senora don dona paciente ya hoy en y me se le ha esta aqui es que hora horas porfa pa necesito necesita quiere quiero ponle pon ponga dale entonces con".split(" "));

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
    if ((m = s.match(/\b(?:en|dentro de) (\d{1,2}) dias?\b/))) return out(addDays(today, Number(m[1])), m[0]);
    if ((m = s.match(/\ben (?:ocho|8) dias\b/))) return out(addDays(today, 7), m[0]);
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

const MOVE = /\b(mueve|mover|mueva|reprograma|reprogramar|cambia|cambiar|cambie|pasa|pasar|pase|aplaza|aplazar|corre|correr)\b/;
/** "mueve la cita de Laura del lunes para el martes a las 4": lo que va después de "para" es el destino. */
function readMove(s: string, raw: string, today: string, shown: string): Read {
    const body = s.replace(MOVE, " ").replace(/\b(la )?(cita|turno|hora)( de)?\b/, " ");
    const cut = body.search(/\b(para|pa|al|hasta)\b/), alt = cut < 0 ? body.search(/\ba (la|las|hoy|manana|pasado|el)\b/) : cut;
    if (alt < 0) return { error: "¿Para cuándo la muevo? Di por ejemplo «mueve la cita de Laura para mañana a las 4»." };
    const from = body.slice(0, alt), to = body.slice(alt).replace(/^(para|pa|al|hasta) /, " ").replace(/^ ?(el|la) (?!\d)/, " ");
    const t = takeTime(to), d = takeDate(t.rest.replace(/\b(de|en|por) la (manana|tarde|noche)\b/g, " "), today, shown);
    if (t.error || d.error) return { error: (t.error || d.error)! };
    if (!t.time && !d.found) return { error: `No entendí para cuándo en «${raw.trim()}». No cambié nada.` };
    const ft = takeTime(from), fd = takeDate(ft.rest.replace(/\b(de|en|por) la (manana|tarde|noche)\b/g, " "), today, shown);
    // "la del lunes", dicho un lunes, es la de hoy
    if (fd.found && fd.date === addDays(today, 7) && !/\bdias?\b/.test(from)) fd.date = today;
    const who = fd.rest.split(/\bcon\b/)[0].split(/[ ,]+/).filter((w) => w && !FILLER.has(w));
    return { order: { verb: "move", date: fd.found ? fd.date : shown, dated: fd.found, time: ft.time, who, pro: [], virtual: false, reason: "", toDate: d.found ? d.date : undefined, toTime: t.time } };
}

const LOOK = new Set("muestra muestrame mostrar muestreme ver veamos vamos ve ir abre abrir abreme pasemos dime que hay tengo tenemos como esta quien quienes viene vienen agenda citas cita pacientes dia semana por favor quiero y para a la las el los de del en".split(" "));

export function readOrder(raw: string, today: string, shown: string): Read {
    // "3:30 p. m." -> "3 y 30 pm" antes de que los signos separen la frase
    const tidy = raw.replace(/\b([ap])\.?\s*m\b\.?/gi, "$1m").replace(/(?:\ba )?(?:\blas? )?\b(\d{1,2}):(\d\d)/gi, " a las $1 y $2").replace(/\bla una\b/gi, "las 1");
    // "3 pm" sin decir "las"
    let s = nums(plain(tidy)).replace(/(las? )?(?<!\by )\b(\d{1,2}) ?(am|pm)\b/g, (_, las, h, p) => `${las ? las : "a las "}${h} ${p}`).replace(/[ ,]+$/, "").replace(/^[ ,]+/, "");
    if (/^(guardar|guarda|confirmar|confirma|confirmo)( todo)?$/.test(s)) return { cmd: "save" };
    if (/^(deshacer|deshaz|borra eso)$/.test(s)) return { cmd: "undo" };
    if (MOVE.test(s)) return readMove(s, raw, today, shown);

    if (/^(confirma|confirmar|confirmo)\b/.test(s)) return { error: "Todavía no manejo la confirmación de una cita por voz. No cambié nada." };

    let reason = "";
    const why = s.match(/\b(?:porque|motivo|debido a)\b[ ,]*(.+)$/);
    if (why) { reason = raw.match(/(?:porque|motivo|debido a)[\s,:]*(.+)$/i)?.[1].trim() ?? why[1]; s = s.slice(0, why.index); }

    const verb: Verb | null =
        /\b(cancela|cancelar|cancele|anula|anular)\b/.test(s) ? "cancel"
            : /\bno (ha )?(llego|llegado|vino|asistio|se presento)\b|\binasistencia\b/.test(s) ? "noshow"
                : /\b(llego|llegaron|ha llegado|ya esta)\b/.test(s) ? "arrive"
                    : /\b(termino|finalizo|completada|finaliza|salio)\b/.test(s) ? "done"
                        : /\b(agenda|agendar|agendame|agende|programa|programar|reserva|reservar|aparta|apunta|apuntar|apuntame|anota|anotame|citame|cita)\b/.test(s) ? "book" : null;
    if (verb === "noshow" && /\b(todavia|aun)\b/.test(s)) return { error: "Entendí que todavía no llega. No marqué nada." };
    if (verb !== "noshow" && verb !== null && /\bno (canceles?|agendes?|cancelar|agendar)\b/.test(s)) return { error: "Entendí que NO lo haga. No cambié nada." };

    const t = takeTime(s);
    if (t.error) return { error: t.error };
    const d = takeDate(t.rest.replace(/\b(de|en|por) la (manana|tarde|noche)\b/g, " "), today, shown);
    if (d.error) return { error: d.error };
    if (!verb) {
        // "la agenda del viernes" muestra ese día; "cuádrame a Laura mañana" no es solo ver
        if (d.found && !t.time && d.rest.split(/[ ,]+/).every((w) => !w || FILLER.has(w) || LOOK.has(w))) return { goTo: d.date };
        return { error: `No entendí «${raw.trim()}». No cambié nada.` };
    }
    let rest = d.rest.replace(/\bno (ha )?(llego|llegado|vino|asistio|se presento)\b/g, " ")
        .replace(/\b(cancela|cancelar|cancele|anula|anular|inasistencia|llego|llegaron|ha llegado|ya esta|termino|finalizo|completada|finaliza|salio|agenda|agendar|agendame|agende|programa|programar|reserva|reservar|aparta|apunta|apuntar|apuntame|anota|anotame|citame)\b/g, " ");
    const virtual = /\bvirtual|\bvideollamada\b|\ben linea\b/.test(rest);
    rest = rest.replace(/\b(virtual(mente)?|videollamada|en linea|presencial)\b/g, " ");
    const words = (x: string) => x.split(/[ ,]+/).filter((w) => w && !FILLER.has(w));
    if (verb === "book" && d.found && !t.time && words(rest).every((w) => LOOK.has(w))) return { goTo: d.date };
    if (verb === "book") rest = rest.replace(/\b(quiere|quiero|necesita|necesito|ponle|ponga|pon)\b/g, " ");
    const [who, ...withPro] = rest.split(/\bcon\b/);
    const pro = words(withPro.join(" ")).filter((w) => !/^(doctora?|dra?|psicolog[oa]|odontolog[oa]|licenciad[oa]|profesional)$/.test(w));
    return { order: { verb, date: d.date, time: t.time, who: words(who), pro, virtual, reason } };
}

/** "Laurita" es Laura y "Juanito" es Juan: así se nombra a la gente en recepción. */
const small = (w: string) => w.length < 6 ? w : w.replace(/cit[oa]$/, "").replace(/ita$/, "a").replace(/ito$/, "");

/** Igual, o con una letra distinta si la palabra es larga (Gomes / Gómez). */
function near(a: string, b: string): boolean {
    if (a === b || small(a) === b) return true;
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
    if (a.k === "move") return `Mover la cita de ${a.appt.patient}: del ${dayName(a.date)}, ${time12(a.appt.start)}, al ${dayName(a.toDate)}, ${time12(a.toTime)}`;
    const what = { reopen: "Reabrir la cita de", cancel: "Cancelar la cita de", arrive: "Llegó", done: "Terminó la cita de", noshow: "No asistió" }[a.k];
    return `${what} ${a.appt.patient}, ${dayName(a.date)}, ${time12(a.appt.start)}`;
}

export function resolveOrder(o: Order, day: Day, now: { date: string; time: string }): Resolved {
    if (o.verb === "book") return resolveBooking(o, day, now);
    if (o.verb === "move") return resolveMove(o, day, now);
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

function resolveMove(o: Order, day: Day, now: { date: string; time: string }): Resolved {
    if (!o.time && !o.who.length) return { error: "¿Cuál cita muevo? Di el nombre o la hora." };
    const pick = <T extends Appt>(list: T[]) => {
        const l = list.filter((a) => a.status === "SCHEDULED" && (!o.time || a.start === o.time));
        return o.who.length ? find(l, o.who, (a) => a.patient) : l;
    };
    // Primero en el día que se ve; si no está, entre las próximas citas
    let list: (Appt & { date: string })[] = pick(day.appointments).map((a) => ({ ...a, date: day.date }));
    if (!list.length && !o.dated) list = pick(day.upcoming ?? []);
    if (!list.length) return { error: `No encuentro una cita pendiente${o.who.length ? ` de «${o.who.join(" ")}»` : ""}${o.dated ? ` el ${dayName(o.date)}` : ""}.` };
    const options = list.slice(0, 6).map((a) => ({ a, toDate: o.toDate ?? a.date, toTime: o.toTime ?? a.start })).filter((x) => x.toDate !== x.a.date || x.toTime !== x.a.start);
    if (!options.length) return { error: "La cita ya está a esa hora." };
    const past = options.find((x) => x.toDate < now.date || (x.toDate === now.date && x.toTime <= now.time));
    if (past) return { error: `Las ${time12(past.toTime)} del ${dayName(past.toDate)} ya pasaron.` };
    const choices = options.map(({ a, toDate, toTime }) => ({ label: `${dayName(a.date)}, ${time12(a.start)}: ${a.patient}`, detail: a.professional, action: { k: "move" as const, date: a.date, appt: a, toDate, toTime } }));
    return choices.length === 1 ? { action: choices[0].action } : { question: "Hay varias citas. ¿Cuál muevo?", choices };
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
    if (patients.length === 1 && patients[0].remaining <= 0) return { error: `${patients[0].name} no tiene saldo de ${day.sessionsLabel.toLowerCase()}. Recárgalo antes de agendar.`, recharge: patients[0].id };
    if (choices.length === 1) return { action: choices[0].action };
    return { question: patients.length > 1 ? "Hay más de un paciente con ese nombre. ¿Cuál es?" : `¿Con quién agendo a ${patients[0].name}?`, choices };
}

/** Avisos antes de confirmar una cita nueva. El servidor vuelve a validar al guardar. */
export function warnings(a: Action, day: Day): string[] {
    if (a.k !== "book" || day.date !== a.date) return [];
    const start = minutes(a.time), end = start + (day.professionals.find((p) => p.id === a.professional.id)?.minutes ?? 60), out: string[] = [];
    const clash = day.appointments.find((x) => x.status === "SCHEDULED" && x.professionalId === a.professional.id && minutes(x.start) < end && minutes(x.end) > start);
    if (clash) out.push(`${a.professional.name} ya atiende a ${clash.patient} a las ${time12(clash.start)}`);
    if (!day.hours.some((h) => h.professionalId === a.professional.id && minutes(h.startTime) <= start && minutes(h.endTime) >= end)) out.push(`Está fuera del horario de ${a.professional.name}.`);
    if (!a.patient.professionalIds.includes(a.professional.id)) out.push(`${a.professional.name} no está asignado a este paciente.`);
    return out;
}
