import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { clean, fail } from "@/lib/patient-access";
import { canCancelAppointment } from "@/lib/appointment-utils";
import { deleteGoogleCalendarEvent } from "@/lib/google-calendar";
import { longClinicDate as long } from "@/lib/timezone";
import { BookingError, moveAppointment } from "@/lib/scheduling";

// El paciente confirma, cancela o mueve su propia cita. Cancelar y mover
// exigen 12 horas de anticipación (la misma regla que se le muestra).
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const user = (await getServerSession(authOptions))?.user as any;
    if (user?.role !== "PATIENT" || !user.profileId) return fail("Entra con tu cuenta de paciente.", 401);
    const b = await req.json().catch(() => null);
    const appt = await prisma.appointment.findFirst({
        where: { id: (await params).id, patientId: user.profileId, companyId: user.companyId },
        include: { psychologist: { select: { user: { select: { id: true } } } } }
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
            await moveAppointment({ id: appt.id, companyId: appt.companyId, date: clean(b.date, 10), time: clean(b.time, 5), byUserId: user.id, by: "patient" });
            return NextResponse.json({ success: true });
        }
        return fail("Acción no válida");
    } catch (error: any) {
        if (error instanceof BookingError) return fail(error.message, error.status);
        if (error?.message === "ALREADY_CHANGED") return fail("La cita cambió mientras tanto. Recarga la página.", 409);
        console.error("Error changing appointment:", error);
        return fail("No se pudo cambiar la cita. Inténtalo de nuevo.", 500);
    }
}
