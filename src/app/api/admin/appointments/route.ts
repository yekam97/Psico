import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { profilesInCenter } from "@/lib/center-scope";
import { createGoogleCalendarEvent } from "@/lib/google-calendar";
import { formatInTimeZone } from "date-fns-tz";
import { es } from "date-fns/locale";
import { clinicDayBounds, dayOfWeekForDateString, formatClinicTime, parseClinicDateTime } from "@/lib/timezone";
import { professionalLabel, sessionLabel } from "@/lib/specialty";

const TIMEZONE = "America/Bogota";

// La llegada del paciente se guarda como una línea al final de `notes`, para no
// cambiar la base de datos. Solo la escriben y leen las funciones de este archivo.
const ARRIVAL = /\n?\[Llegada (\d{2}:\d{2})\]/;

// Agenda de un día: citas del centro y las listas que la voz necesita para
// reconocer nombres (src/lib/voice/agenda.ts).
export async function GET(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || (session.user as any).role !== "ADMIN") {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const companyId = (session.user as any).companyId;
    const date = req.nextUrl.searchParams.get("date") || "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return NextResponse.json({ error: "Falta la fecha" }, { status: 400 });
    }

    try {
        const { start, end } = clinicDayBounds(date);
        const name = { select: { user: { select: { name: true } } } };
        const [company, appointments, patients, professionals, hours] = await Promise.all([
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
                select: { id: true, user: { select: { name: true } } }
            }),
            (prisma as any).availability.findMany({
                where: { companyId, dayOfWeek: dayOfWeekForDateString(date), isActive: true },
                select: { psychologistId: true, startTime: true, endTime: true }
            })
        ]);

        return NextResponse.json({
            date,
            sessionsLabel: sessionLabel(company?.specialty),
            appointments: appointments.map((a: any) => ({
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
            })),
            patients: patients.map((p: any) => ({
                id: p.id,
                name: p.user.name || "Sin nombre",
                email: p.user.email,
                remaining: p.therapyInventory?.remaining ?? 0,
                professionalIds: p.assignedPsychologists.map((x: any) => x.psychologistId)
            })),
            professionals: professionals.map((p: any) => ({ id: p.id, name: p.user.name || "Sin nombre" })),
            hours: hours.map((h: any) => ({ professionalId: h.psychologistId, startTime: h.startTime, endTime: h.endTime }))
        });
    } catch (error) {
        console.error("Error fetching day agenda:", error);
        return NextResponse.json({ error: "Error al cargar la agenda" }, { status: 500 });
    }
}

// Marca la llegada del paciente a la sala.
export async function PATCH(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || (session.user as any).role !== "ADMIN") {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await req.json();

    try {
        const appointment = await (prisma as any).appointment.findFirst({
            where: { id, companyId: (session.user as any).companyId }
        });
        if (!appointment) {
            return NextResponse.json({ error: "Cita no encontrada" }, { status: 404 });
        }
        if (appointment.status !== "SCHEDULED") {
            return NextResponse.json({ error: "Esa cita ya no está programada" }, { status: 400 });
        }
        const arrivedAt = formatClinicTime(new Date());
        if (!ARRIVAL.test(appointment.notes || "")) {
            await (prisma as any).appointment.update({
                where: { id },
                data: { notes: `${appointment.notes || ""}\n[Llegada ${arrivedAt}]`.trim() }
            });
        }
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Error marking arrival:", error);
        return NextResponse.json({ error: "Error al marcar la llegada" }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    const session = await getServerSession(authOptions);

    if (!session || (session.user as any).role !== "ADMIN") {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const companyId = (session.user as any).companyId;
    const { patientId, psychologistId, startTime, duration, type, notes } = await req.json();

    if (!patientId || !psychologistId || !startTime) {
        return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    try {
        if (!(await profilesInCenter([patientId], companyId, "PATIENT")) || !(await profilesInCenter([psychologistId], companyId, "PSYCHOLOGIST"))) {
            return NextResponse.json({ error: "El paciente o el profesional no pertenece a tu centro" }, { status: 400 });
        }

        const company = await (prisma.company as any).findUnique({
            where: { id: companyId },
            select: { specialty: true, physicalRooms: true }
        });
        const proLabel = professionalLabel(company?.specialty);
        const sessionsLabel = sessionLabel(company?.specialty);

        // Enforce that the user has therapy inventory
        const inventory = await (prisma as any).therapyInventory.findUnique({
            where: { patientId }
        });

        if (!inventory || inventory.remaining <= 0) {
            return NextResponse.json({ error: `El paciente no tiene saldo de ${sessionsLabel.toLowerCase()} disponible.` }, { status: 400 });
        }

        const start = parseClinicDateTime(startTime);
        const end = new Date(start.getTime() + (duration || 60) * 60000);

        // Psychologist Overlap Check
        const overlappingPsychologistAppt = await (prisma as any).appointment.findFirst({
            where: {
                psychologistId,
                status: "SCHEDULED",
                startTime: { lt: end },
                endTime: { gt: start }
            }
        });

        if (overlappingPsychologistAppt) {
            return NextResponse.json({ error: `El ${proLabel.toLowerCase()} ya tiene una cita programada en ese horario.` }, { status: 400 });
        }

        // Room Availability Check for IN_PERSON appointments
        if (type === "IN_PERSON") {
            const roomsCount = (company as any)?.physicalRooms || 1;

            const concurrentAppointments = await (prisma as any).appointment.count({
                where: {
                    companyId,
                    type: "IN_PERSON",
                    status: "SCHEDULED",
                    startTime: { lt: end },
                    endTime: { gt: start }
                }
            });

            if (concurrentAppointments >= roomsCount) {
                return NextResponse.json({
                    error: `No hay consultorios físicos disponibles para esta hora. (Máximo: ${roomsCount})`
                }, { status: 400 });
            }
        }

        const appointment = await (prisma as any).appointment.create({
            data: {
                companyId,
                patientId,
                psychologistId,
                startTime: start,
                endTime: end,
                type,
                notes,
                status: "SCHEDULED"
            }
        });

        // Deduct therapy session since admin scheduled it
        await (prisma as any).therapyInventory.update({
            where: { patientId },
            data: {
                remaining: { decrement: 1 },
                history: {
                    create: {
                        amount: -1,
                        type: "SESSION_COMPLETED",
                        appointmentId: appointment.id,
                        notes: "Cita agendada por administrador"
                    }
                }
            }
        });

        // Ya tiene cita con este profesional: sale de su lista de espera (non-blocking)
        await (prisma as any).waitlist.deleteMany({ where: { companyId, patientId, psychologistId } })
            .catch((e: unknown) => console.error("Error clearing waitlist (non-blocking):", e));

        // Google Calendar integration (non-blocking)
        try {
            const [patient, psychologist] = await Promise.all([
                (prisma as any).profile.findUnique({
                    where: { id: patientId },
                    include: { user: { select: { email: true, name: true } } }
                }),
                (prisma as any).profile.findUnique({
                    where: { id: psychologistId },
                    include: { user: { select: { email: true, name: true } } }
                })
            ]);

            const attendeeEmails = [patient.user.email, psychologist.user.email].filter(Boolean);
            const isVirtual = type === "VIRTUAL";
            const dateStr = formatInTimeZone(start, TIMEZONE, "EEEE d 'de' MMMM, h:mm a", { locale: es });
            const typeLabel = isVirtual ? "Virtual (Google Meet)" : "Presencial";

            const { eventId, meetingLink } = await createGoogleCalendarEvent({
                title: `Sesión: ${patient.user.name} - ${psychologist.user.name}`,
                description: `Cita ${typeLabel}\nPaciente: ${patient.user.name}\n${proLabel}: ${psychologist.user.name}\nFecha: ${dateStr}${notes ? `\nNotas: ${notes}` : ""}`,
                startTime: start,
                endTime: end,
                attendeeEmails,
                isVirtual
            });

            if (eventId) {
                await (prisma as any).appointment.update({
                    where: { id: appointment.id },
                    data: { googleEventId: eventId, meetingLink }
                });
                appointment.googleEventId = eventId;
                appointment.meetingLink = meetingLink;
            }
        } catch (calendarError) {
            console.error("Google Calendar integration error (non-blocking):", calendarError);
        }

        // Internal notification to patient and psychologist about the new appointment
        try {
            const [patientProfile, psychologistProfile] = await Promise.all([
                (prisma as any).profile.findUnique({
                    where: { id: patientId },
                    include: { user: { select: { id: true, name: true } } }
                }),
                (prisma as any).profile.findUnique({
                    where: { id: psychologistId },
                    include: { user: { select: { id: true, name: true } } }
                })
            ]);

            const adminUserId = (session.user as any).id;
            const isVirtual = type === "VIRTUAL";
            const dateStr = formatInTimeZone(start, TIMEZONE, "EEEE d 'de' MMMM, h:mm a", { locale: es });
            const typeLabel = isVirtual ? "Virtual" : "Presencial";

            let patientMessage = `Tu cita ha sido agendada exitosamente.\n\n📅 Fecha: ${dateStr}\n👤 ${proLabel}: ${psychologistProfile.user.name}\n📍 Modalidad: ${typeLabel}`;
            let psychologistMessage = `Nueva cita agendada.\n\n📅 Fecha: ${dateStr}\n👤 Paciente: ${patientProfile.user.name}\n📍 Modalidad: ${typeLabel}`;

            if (isVirtual && appointment.meetingLink) {
                const meetLink = `\n\n🔗 Link de Google Meet:\n${appointment.meetingLink}`;
                patientMessage += meetLink;
                psychologistMessage += meetLink;
            }

            // Send both messages from admin account to avoid duplicate display
            await Promise.all([
                (prisma as any).message.create({
                    data: {
                        companyId,
                        senderId: adminUserId,
                        receiverId: patientProfile.user.id,
                        content: patientMessage
                    }
                }),
                (prisma as any).message.create({
                    data: {
                        companyId,
                        senderId: adminUserId,
                        receiverId: psychologistProfile.user.id,
                        content: psychologistMessage
                    }
                })
            ]);
        } catch (notificationError) {
            console.error("Error sending appointment notification (non-blocking):", notificationError);
        }

        return NextResponse.json(appointment);
    } catch (error) {
        console.error("Error creating admin appointment:", error);
        return NextResponse.json({ error: "Error creating appointment" }, { status: 500 });
    }
}
