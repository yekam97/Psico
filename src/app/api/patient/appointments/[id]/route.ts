import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { formatInTimeZone } from "date-fns-tz";
import { es } from "date-fns/locale";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { clean, fail } from "@/lib/patient-access";
import { canCancelAppointment } from "@/lib/appointment-utils";
import { deleteGoogleCalendarEvent, moveGoogleCalendarEvent } from "@/lib/google-calendar";
import { CLINIC_TIMEZONE, dayOfWeekForDateString, parseClinicDateTime } from "@/lib/timezone";

const long = (d: Date) => formatInTimeZone(d, CLINIC_TIMEZONE, "EEEE d 'de' MMMM, h:mm a", { locale: es });

// El paciente confirma, cancela o mueve su propia cita. Cancelar y mover
// exigen 12 horas de anticipación (la misma regla que se le muestra).
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const user = (await getServerSession(authOptions))?.user as any;
    if (user?.role !== "PATIENT" || !user.profileId) return fail("Unauthorized", 401);
    const b = await req.json().catch(() => null);
    const appt = await prisma.appointment.findFirst({
        where: { id: (await params).id, patientId: user.profileId, companyId: user.companyId },
        include: { psychologist: { select: { user: { select: { id: true } } } }, company: { select: { physicalRooms: true } } }
    });
    if (!appt) return fail("Cita no encontrada", 404);
    if (appt.status !== "SCHEDULED" || appt.startTime <= new Date()) return fail("Esta cita ya no se puede cambiar.", 409);
    const live = { id: appt.id, status: "SCHEDULED" as const, startTime: appt.startTime };
    const notify = (content: string) => prisma.message.create({ data: { companyId: appt.companyId, senderId: user.id, receiverId: appt.psychologist.user.id, content } })
        .catch((e) => console.error("Error notifying professional (non-blocking):", e));

    try {
        if (b?.action === "confirm") {
            await prisma.appointment.updateMany({ where: live, data: { confirmedAt: new Date() } });
            return NextResponse.json({ success: true });
        }
        if (!canCancelAppointment(appt.startTime)) return fail("Faltan menos de 12 horas. Comunícate con tu centro.");

        if (b?.action === "cancel") {
            const reason = clean(b.reason, 200);
            await prisma.$transaction(async (tx) => {
                // Si dos clics llegan a la vez, solo uno cancela y devuelve la sesión
                const done = await tx.appointment.updateMany({ where: live, data: { status: "CANCELLED", cancellationReason: reason || "Cancelada por el paciente" } });
                if (!done.count) throw new Error("ALREADY_CHANGED");
                const inventory = await tx.therapyInventory.findUnique({ where: { patientId: user.profileId } });
                if (inventory) {
                    await tx.therapyInventory.update({ where: { id: inventory.id }, data: { remaining: { increment: 1 } } });
                    await tx.therapyTransaction.create({ data: { inventoryId: inventory.id, amount: 1, type: "REFUND", appointmentId: appt.id, notes: "Sesión devuelta: el paciente canceló" } });
                }
            });
            await notify(`Cancelé mi cita del ${long(appt.startTime)}.${reason ? ` Motivo: ${reason}` : ""}`);
            if (appt.googleEventId) await deleteGoogleCalendarEvent(appt.googleEventId);
            return NextResponse.json({ success: true });
        }

        if (b?.action === "move") {
            const date = clean(b.date, 10), time = clean(b.time, 5);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return fail("Elige el día y la hora.");
            const start = parseClinicDateTime(`${date}T${time}:00`), end = new Date(start.getTime() + (appt.endTime.getTime() - appt.startTime.getTime()));
            if (isNaN(start.getTime()) || start.getTime() < Date.now() + 60 * 60 * 1000) return fail("Elige una hora más adelante.");
            const hours = await prisma.availability.findMany({ where: { companyId: appt.companyId, psychologistId: appt.psychologistId, dayOfWeek: dayOfWeekForDateString(date), isActive: true } });
            if (!hours.some((h) => h.startTime <= time && time < h.endTime)) return fail("El profesional no atiende a esa hora.");
            await prisma.$transaction(async (tx) => {
                const overlap = { id: { not: appt.id }, status: "SCHEDULED" as const, startTime: { lt: end }, endTime: { gt: start } };
                if (await tx.appointment.findFirst({ where: { ...overlap, psychologistId: appt.psychologistId } })) throw new Error("TAKEN");
                if (appt.type === "IN_PERSON" && await tx.appointment.count({ where: { ...overlap, companyId: appt.companyId, type: "IN_PERSON" } }) >= (appt.company.physicalRooms || 1)) throw new Error("NO_ROOM");
                const done = await tx.appointment.updateMany({ where: live, data: { startTime: start, endTime: end, confirmedAt: null, whatsappSentAt: null } });
                if (!done.count) throw new Error("ALREADY_CHANGED");
            }, { isolationLevel: "Serializable" });
            await notify(`Moví mi cita del ${long(appt.startTime)} al ${long(start)}.`);
            if (appt.googleEventId) await moveGoogleCalendarEvent(appt.googleEventId, start, end);
            return NextResponse.json({ success: true });
        }
        return fail("Acción no válida");
    } catch (error: any) {
        if (error?.message === "TAKEN" || error?.code === "P2034") return fail("Esa hora se acaba de ocupar. Elige otra.", 409);
        if (error?.message === "NO_ROOM") return fail("No hay consultorio disponible a esa hora. Elige otra.", 409);
        if (error?.message === "ALREADY_CHANGED") return fail("La cita cambió mientras tanto. Recarga la página.", 409);
        console.error("Error changing appointment:", error);
        return fail("No se pudo cambiar la cita. Inténtalo de nuevo.", 500);
    }
}
