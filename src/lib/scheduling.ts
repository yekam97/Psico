import type { Prisma } from "@prisma/client";
import prisma from "./prisma";
import { createGoogleCalendarEvent, moveGoogleCalendarEvent } from "./google-calendar";
import { addDaysTo, clinicDayBounds, clinicToday, dayOfWeekForDateString, formatClinicTime, longClinicDate, parseClinicDateTime } from "./timezone";
import { professionalLabel, sessionLabel } from "./specialty";
import { inboxOf, realEmail } from "./people";

/** Un motivo que se le puede mostrar a la persona. */
export class BookingError extends Error { constructor(message: string, readonly status = 409) { super(message); } }

export const DEFAULT_MINUTES = 60;
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const isDate = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && addDaysTo(d, 0) === d;
const isTime = (t: unknown): t is string => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

/** Horas libres de un profesional entre dos fechas. Un solo cálculo para pacientes, recepción y médicos. */
export async function freeSlots(companyId: string, psychologistId: string, from: string, to: string, ignoreAppointment?: string): Promise<Record<string, string[]>> {
    const [hours, off, profile, booked] = await Promise.all([
        prisma.availability.findMany({ where: { companyId, psychologistId, isActive: true } }),
        prisma.timeOff.findMany({ where: { companyId, psychologistId, startDate: { lte: to }, endDate: { gte: from } } }),
        prisma.profile.findUnique({ where: { id: psychologistId }, select: { sessionMinutes: true } }),
        prisma.appointment.findMany({
            where: { psychologistId, status: { in: ["SCHEDULED", "COMPLETED"] }, id: ignoreAppointment ? { not: ignoreAppointment } : undefined, startTime: { lte: clinicDayBounds(to).end }, endTime: { gte: clinicDayBounds(from).start } },
            select: { startTime: true, endTime: true }
        })
    ]);
    const length = profile?.sessionMinutes || DEFAULT_MINUTES, soon = Date.now() + 60 * 60 * 1000;
    const result: Record<string, string[]> = {};
    for (let date = from; date <= to; date = addDaysTo(date, 1)) {
        const slots = new Set<string>();
        if (!off.some((o) => o.startDate <= date && date <= o.endDate)) {
            for (const h of hours.filter((x) => x.dayOfWeek === dayOfWeekForDateString(date))) {
                for (let m = minutes(h.startTime); m + length <= minutes(h.endTime); m += length) {
                    const start = parseClinicDateTime(`${date}T${clock(m)}:00`).getTime(), end = start + length * 60000;
                    if (start > soon && !booked.some((b) => b.startTime.getTime() < end && b.endTime.getTime() > start)) slots.add(clock(m));
                }
            }
        }
        result[date] = [...slots].sort();
    }
    return result;
}

/** Horas de un día y, si está lleno, el próximo día con cupo (hasta 60 días). */
export async function daySlots(companyId: string, psychologistId: string, date: string) {
    const slots = (await freeSlots(companyId, psychologistId, date, date))[date];
    if (slots.length) return { slots, next: null };
    const today = clinicToday(), from = date < today ? today : date;
    const ahead = await freeSlots(companyId, psychologistId, from, addDaysTo(from, 60));
    return { slots, next: Object.keys(ahead).find((d) => ahead[d].length) ?? null };
}

// Todas las reservas de un centro pasan de una en una: sin esto, dos personas
// que confirman en el mismo segundo pueden quedar con la misma hora o gastar
// dos veces la misma sesión. El candado se suelta solo al terminar.
const lockCenter = (tx: Prisma.TransactionClient, companyId: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${companyId}))`;

async function assertFree(tx: Prisma.TransactionClient, a: { companyId: string; psychologistId: string; patientId: string; type: string; start: Date; end: Date; ignore?: string }) {
    const overlap = { ...(a.ignore ? { id: { not: a.ignore } } : {}), status: "SCHEDULED" as const, startTime: { lt: a.end }, endTime: { gt: a.start } };
    const company = await tx.company.findUniqueOrThrow({ where: { id: a.companyId }, select: { physicalRooms: true, specialty: true } });
    if (await tx.appointment.findFirst({ where: { ...overlap, psychologistId: a.psychologistId }, select: { id: true } }))
        throw new BookingError(`El ${professionalLabel(company.specialty).toLowerCase()} ya tiene una cita en ese horario. Elige otra hora.`);
    if (await tx.appointment.findFirst({ where: { ...overlap, patientId: a.patientId }, select: { id: true } }))
        throw new BookingError("El paciente ya tiene otra cita a esa hora.");
    if (a.type === "IN_PERSON" && await tx.appointment.count({ where: { ...overlap, companyId: a.companyId, type: "IN_PERSON" } }) >= (company.physicalRooms || 1))
        throw new BookingError("No hay consultorios disponibles a esa hora. Elige otra o hazla virtual.");
}

/** Reglas de la hora: nunca en el pasado ni en días bloqueados. El paciente, además, solo en horas libres. */
async function assertTime(a: { companyId: string; psychologistId: string; date: string; time: string; onlyFree: boolean; ignore?: string }) {
    if (!isDate(a.date) || !isTime(a.time)) throw new BookingError("Elige el día y la hora.", 400);
    const start = parseClinicDateTime(`${a.date}T${a.time}:00`);
    if (start.getTime() <= Date.now()) throw new BookingError("Esa hora ya pasó. Elige una más adelante.", 400);
    if (await prisma.timeOff.findFirst({ where: { companyId: a.companyId, psychologistId: a.psychologistId, startDate: { lte: a.date }, endDate: { gte: a.date } }, select: { id: true } }))
        throw new BookingError("El profesional no atiende ese día.", 400);
    if (a.onlyFree && !(await freeSlots(a.companyId, a.psychologistId, a.date, a.date, a.ignore))[a.date].includes(a.time))
        throw new BookingError("Esa hora ya no está disponible. Elige otra.");
    return start;
}

const person = { select: { sessionMinutes: true, user: { select: { id: true, name: true, email: true, guardianId: true } } } } as const;

export async function bookAppointment(b: { companyId: string; patientId: string; psychologistId: string; date: string; time: string; type: string; notes?: string; byUserId: string; by: "patient" | "staff" }) {
    const type = b.type === "VIRTUAL" ? "VIRTUAL" as const : "IN_PERSON" as const;
    const start = await assertTime({ ...b, onlyFree: b.by === "patient" });
    const [patient, professional, company] = await Promise.all([
        prisma.profile.findUniqueOrThrow({ where: { id: b.patientId }, ...person }),
        prisma.profile.findUniqueOrThrow({ where: { id: b.psychologistId }, ...person }),
        prisma.company.findUniqueOrThrow({ where: { id: b.companyId }, select: { specialty: true } })
    ]);
    const end = new Date(start.getTime() + (professional.sessionMinutes || DEFAULT_MINUTES) * 60000);
    const sessions = sessionLabel(company.specialty).toLowerCase();

    const appointment = await prisma.$transaction(async (tx) => {
        await lockCenter(tx, b.companyId);
        await assertFree(tx, { ...b, type, start, end });
        // La condición `gt: 0` impide que el saldo baje de cero
        const paid = await tx.therapyInventory.updateMany({ where: { patientId: b.patientId, remaining: { gt: 0 } }, data: { remaining: { decrement: 1 } } });
        if (!paid.count) throw new BookingError(b.by === "patient" ? `No tienes ${sessions} disponibles. Pídele a tu centro que recargue tu saldo.` : `El paciente no tiene saldo de ${sessions}. Recárgalo antes de agendar.`, 400);
        const created = await tx.appointment.create({ data: { companyId: b.companyId, patientId: b.patientId, psychologistId: b.psychologistId, startTime: start, endTime: end, type, notes: b.notes, status: "SCHEDULED" } });
        const inventory = await tx.therapyInventory.findUniqueOrThrow({ where: { patientId: b.patientId }, select: { id: true } });
        await tx.therapyTransaction.create({ data: { inventoryId: inventory.id, amount: -1, type: "SESSION_COMPLETED", appointmentId: created.id, notes: b.by === "patient" ? "Cita agendada" : "Cita agendada por el centro" } });
        await tx.waitlist.deleteMany({ where: { companyId: b.companyId, patientId: b.patientId, psychologistId: b.psychologistId } });
        return created;
    }, { timeout: 15000, maxWait: 10000 });

    // Lo que sigue no puede dañar una cita que ya quedó guardada
    let meetingLink: string | null = null;
    const label = professionalLabel(company.specialty), place = type === "VIRTUAL" ? "Virtual" : "Presencial";
    if (process.env.GOOGLE_CLIENT_EMAIL) try {
        const guardian = patient.user.guardianId ? await prisma.user.findUnique({ where: { id: patient.user.guardianId }, select: { email: true } }) : null;
        const event = await createGoogleCalendarEvent({
            title: `Sesión: ${patient.user.name} - ${professional.user.name}`,
            description: `Cita ${place}\nPaciente: ${patient.user.name}\n${label}: ${professional.user.name}\nFecha: ${longClinicDate(start)}`,
            startTime: start, endTime: end, isVirtual: type === "VIRTUAL",
            attendeeEmails: [guardian?.email ?? realEmail(patient.user.email), professional.user.email].filter((x): x is string => !!x)
        });
        if (event.eventId) {
            await prisma.appointment.update({ where: { id: appointment.id }, data: { googleEventId: event.eventId, meetingLink: event.meetingLink } });
            meetingLink = event.meetingLink;
        }
    } catch (e) { console.error("Google Calendar (non-blocking):", e); }

    const details = (who: string) => `\n\n📅 Fecha: ${longClinicDate(start)}\n👤 ${who}\n📍 Modalidad: ${place}${meetingLink ? `\n\n🔗 Link de Google Meet:\n${meetingLink}` : ""}`;
    await notify(b.companyId, b.byUserId, [
        [professional.user.id, `Nueva cita agendada.${details(`Paciente: ${patient.user.name}`)}`],
        [inboxOf(patient.user), `Cita agendada${patient.user.guardianId ? ` para ${patient.user.name}` : ""}.${details(`${label}: ${professional.user.name}`)}`]
    ]);
    return { ...appointment, meetingLink };
}

export async function moveAppointment(m: { id: string; companyId: string; date: string; time: string; byUserId: string; by: "patient" | "staff" }) {
    const appt = await prisma.appointment.findFirst({ where: { id: m.id, companyId: m.companyId }, include: { patient: person, psychologist: person } });
    if (!appt) throw new BookingError("Cita no encontrada", 404);
    if (appt.status !== "SCHEDULED") throw new BookingError("Esa cita ya no está programada.");
    const start = await assertTime({ companyId: m.companyId, psychologistId: appt.psychologistId, date: m.date, time: m.time, onlyFree: m.by === "patient", ignore: appt.id });
    const end = new Date(start.getTime() + (appt.endTime.getTime() - appt.startTime.getTime()));
    await prisma.$transaction(async (tx) => {
        await lockCenter(tx, m.companyId);
        await assertFree(tx, { companyId: m.companyId, psychologistId: appt.psychologistId, patientId: appt.patientId, type: appt.type, start, end, ignore: appt.id });
        const done = await tx.appointment.updateMany({ where: { id: appt.id, status: "SCHEDULED", startTime: appt.startTime }, data: { startTime: start, endTime: end, confirmedAt: null, whatsappSentAt: null, notes: appt.notes?.replace(/\n?\[Llegada \d{2}:\d{2}\]/, "") } });
        if (!done.count) throw new BookingError("La cita cambió mientras tanto. Recarga la página.");
    }, { timeout: 15000, maxWait: 10000 });
    const text = `La cita del ${longClinicDate(appt.startTime)} se movió al ${longClinicDate(start)}.`;
    await notify(m.companyId, m.byUserId, [
        [appt.psychologist.user.id, `${text}\n👤 Paciente: ${appt.patient.user.name}`],
        [inboxOf(appt.patient.user), `${text}\n👤 Paciente: ${appt.patient.user.name}`]
    ]);
    if (appt.googleEventId) await moveGoogleCalendarEvent(appt.googleEventId, start, end);
}

/** Deja mensajes en el chat interno. Nadie se escribe a sí mismo. */
export async function notify(companyId: string, senderId: string, messages: [string, string][]) {
    const data = messages.filter(([to]) => to !== senderId).map(([receiverId, content]) => ({ companyId, senderId, receiverId, content }));
    if (data.length) await prisma.message.createMany({ data }).catch((e) => console.error("Error notifying (non-blocking):", e));
}

export { formatClinicTime };
