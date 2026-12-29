import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { profilesInCenter } from "@/lib/center-scope";
import { fail } from "@/lib/patient-access";
import { bookAppointment, BookingError, DEFAULT_MINUTES, moveAppointment } from "@/lib/scheduling";
import { aiEnabled } from "@/lib/ai/gemini";
import { realEmail } from "@/lib/people";
import { addDaysTo, clinicDayBounds, clinicToday, dayOfWeekForDateString, formatClinicTime } from "@/lib/timezone";
import { sessionLabel } from "@/lib/specialty";

// La llegada del paciente se guarda como una línea al final de `notes`, para no
// cambiar la base de datos. Solo la escriben y leen las funciones de este archivo.
const ARRIVAL = /\n?\[Llegada (\d{2}:\d{2})\]/;

// Agenda de un día: citas del centro y las listas que la voz necesita para
// reconocer nombres (src/lib/voice/agenda.ts).
export async function GET(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || (session.user as any).role !== "ADMIN") {
        return NextResponse.json({ error: "Tu sesión no tiene permiso para esto. Entra de nuevo." }, { status: 401 });
    }
    const companyId = (session.user as any).companyId;
    const date = req.nextUrl.searchParams.get("date") || "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return NextResponse.json({ error: "Falta la fecha" }, { status: 400 });
    }

    try {
        const { start, end } = clinicDayBounds(date);
        const name = { select: { user: { select: { name: true } } } };
        const [company, appointments, patients, professionals, hours, off, upcoming] = await Promise.all([
            (prisma.company as any).findUnique({ where: { id: companyId }, select: { specialty: true } }),
            (prisma as any).appointment.findMany({
                where: { companyId, startTime: { gte: start, lte: end } },
                include: { patient: { select: { phone: true, user: { select: { name: true } } } }, psychologist: name },
                orderBy: { startTime: "asc" }
            }),
            (prisma as any).profile.findMany({
                where: { user: { companyId, role: "PATIENT" } },
                select: {
                    id: true,
                    user: { select: { name: true, email: true } },
                    therapyInventory: { select: { remaining: true } },
                    assignedPsychologists: { select: { psychologistId: true } }
                }
            }),
            (prisma as any).profile.findMany({
                where: { user: { companyId, role: "PSYCHOLOGIST" } },
                select: { id: true, sessionMinutes: true, user: { select: { name: true } } }
            }),
            (prisma as any).availability.findMany({
                where: { companyId, dayOfWeek: dayOfWeekForDateString(date), isActive: true },
                select: { psychologistId: true, startTime: true, endTime: true }
            }),
            prisma.timeOff.findMany({ where: { companyId, startDate: { lte: date }, endDate: { gte: date } }, select: { psychologistId: true } }),
            // Próximas citas, para poder decir "mueve la cita de Laura" sin buscar antes el día
            (prisma as any).appointment.findMany({
                where: { companyId, status: "SCHEDULED", startTime: { gte: new Date(), lte: clinicDayBounds(addDaysTo(clinicToday(), 90)).end } },
                include: { patient: { select: { phone: true, user: { select: { name: true } } } }, psychologist: name },
                orderBy: { startTime: "asc" }, take: 500
            })
        ]);

        const view = (a: any) => ({
            id: a.id,
            patientId: a.patientId,
            professionalId: a.psychologistId,
            patient: a.patient.user.name || "Sin nombre",
            phone: a.patient.phone,
            confirmed: !!a.confirmedAt,
            professional: a.psychologist.user.name || "Sin nombre",
            start: formatClinicTime(a.startTime),
            end: formatClinicTime(a.endTime),
            status: a.status,
            type: a.type,
            arrivedAt: a.notes?.match(ARRIVAL)?.[1] ?? null
        });
        return NextResponse.json({
            date,
            ai: aiEnabled(),
            sessionsLabel: sessionLabel(company?.specialty),
            appointments: appointments.map(view),
            upcoming: upcoming.map((a: any) => ({ ...view(a), date: clinicToday(a.startTime) })),
            patients: patients.map((p: any) => ({
                id: p.id,
                name: p.user.name || "Sin nombre",
                email: realEmail(p.user.email) ?? undefined,
                remaining: p.therapyInventory?.remaining ?? 0,
                professionalIds: p.assignedPsychologists.map((x: any) => x.psychologistId)
            })),
            professionals: professionals.map((p: any) => ({ id: p.id, name: p.user.name || "Sin nombre", minutes: p.sessionMinutes || DEFAULT_MINUTES })),
            hours: hours.filter((h: any) => !off.some((o) => o.psychologistId === h.psychologistId)).map((h: any) => ({ professionalId: h.psychologistId, startTime: h.startTime, endTime: h.endTime }))
        });
    } catch (error) {
        console.error("Error fetching day agenda:", error);
        return NextResponse.json({ error: "Error al cargar la agenda" }, { status: 500 });
    }
}

// Marca la llegada, o mueve la cita a otro día u hora (`action: "move"`). El
// profesional solo puede mover las suyas.
export async function PATCH(req: NextRequest) {
    const user = (await getServerSession(authOptions))?.user as any;
    if (user?.role !== "ADMIN" && user?.role !== "PSYCHOLOGIST") return fail("No tienes permiso.", 401);
    const { id, action, date, time } = await req.json();

    try {
        const appointment = await prisma.appointment.findFirst({ where: { id: String(id), companyId: user.companyId, ...(user.role === "PSYCHOLOGIST" ? { psychologistId: user.profileId } : {}) } });
        if (!appointment) return fail("Cita no encontrada", 404);
        if (action === "move") {
            await moveAppointment({ id: appointment.id, companyId: user.companyId, date, time, byUserId: user.id, by: "staff" });
            return NextResponse.json({ success: true });
        }
        if (appointment.status !== "SCHEDULED") return fail("Esa cita ya no está programada");
        if (!ARRIVAL.test(appointment.notes || "")) {
            await prisma.appointment.update({ where: { id: appointment.id }, data: { notes: `${appointment.notes || ""}\n[Llegada ${formatClinicTime(new Date())}]`.trim() } });
        }
        return NextResponse.json({ success: true });
    } catch (error) {
        if (error instanceof BookingError) return fail(error.message, error.status);
        console.error("Error changing appointment:", error);
        return fail("No se pudo cambiar la cita. Inténtalo de nuevo.", 500);
    }
}

// Agenda una cita. El administrador, para cualquiera del centro; el
// profesional, solo consigo mismo y con sus pacientes asignados.
export async function POST(req: NextRequest) {
    const user = (await getServerSession(authOptions))?.user as any;
    if (user?.role !== "ADMIN" && user?.role !== "PSYCHOLOGIST") return fail("No tienes permiso.", 401);
    const b = await req.json().catch(() => null);
    const psychologistId = user.role === "PSYCHOLOGIST" ? user.profileId : b?.psychologistId;
    const [date, time] = String(b?.startTime ?? "").split("T");
    if (typeof b?.patientId !== "string" || typeof psychologistId !== "string" || !time) return fail("Elige el paciente, el profesional, el día y la hora.");

    try {
        if (!(await profilesInCenter([b.patientId], user.companyId, "PATIENT")) || !(await profilesInCenter([psychologistId], user.companyId, "PSYCHOLOGIST"))) {
            return fail("El paciente o el profesional no pertenece a tu centro");
        }
        if (user.role === "PSYCHOLOGIST" && !(await prisma.patientPsychologist.findFirst({ where: { patientId: b.patientId, psychologistId }, select: { id: true } }))) return fail("Ese paciente no está asignado a ti", 403);
        return NextResponse.json(await bookAppointment({
            companyId: user.companyId, patientId: b.patientId, psychologistId, date, time: time.slice(0, 5), type: b.type,
            notes: typeof b.notes === "string" ? b.notes.slice(0, 500) : undefined, byUserId: user.id, by: "staff"
        }));
    } catch (error) {
        if (error instanceof BookingError) return fail(error.message, error.status);
        console.error("Error creating admin appointment:", error);
        return fail("No se pudo agendar la cita. Inténtalo de nuevo.", 500);
    }
}
