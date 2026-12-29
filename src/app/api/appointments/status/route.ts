import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { clean, fail } from "@/lib/patient-access";
import { deleteGoogleCalendarEvent } from "@/lib/google-calendar";
import { notify } from "@/lib/scheduling";
import { inboxOf } from "@/lib/people";
import { clinicDayBounds, clinicToday, longClinicDate } from "@/lib/timezone";

const FINAL = ["COMPLETED", "NOSHOW"];

// Cierra, cancela o reabre una cita. El administrador cambia las de su centro
// y el profesional solo las suyas.
export async function PATCH(req: NextRequest) {
    const user = (await getServerSession(authOptions))?.user as any;
    if (user?.role !== "ADMIN" && user?.role !== "PSYCHOLOGIST") return fail("No tienes permiso.", 401);
    const b = await req.json().catch(() => null);
    const status = b?.status as string, reason = clean(b?.cancellationReason, 300);
    if (![...FINAL, "CANCELLED", "SCHEDULED"].includes(status)) return fail("Estado no válido.");

    const appt = await prisma.appointment.findFirst({
        where: { id: String(b.id ?? ""), companyId: user.companyId, ...(user.role === "PSYCHOLOGIST" ? { psychologistId: user.profileId } : {}) },
        include: { patient: { select: { user: { select: { id: true, name: true, guardianId: true } } } }, psychologist: { select: { user: { select: { id: true } } } } }
    });
    if (!appt) return fail("Cita no encontrada", 404);
    // Deshacer solo devuelve lo ya cerrado; una cancelada se agenda de nuevo
    const from = status === "SCHEDULED" ? FINAL : ["SCHEDULED"];
    if (!from.includes(appt.status)) return fail(status === "SCHEDULED" ? "Esa cita no se puede reabrir. Agenda una nueva." : "Esa cita ya estaba cerrada. Recarga la página.", 409);
    if (FINAL.includes(status) && appt.startTime > clinicDayBounds(clinicToday()).end) return fail("Esa cita todavía no ha llegado. Solo puedes cerrar las de hoy o anteriores.");

    try {
        await prisma.$transaction(async (tx) => {
            const done = await tx.appointment.updateMany({
                where: { id: appt.id, status: appt.status },
                data: { status: status as "COMPLETED", cancellationReason: status === "CANCELLED" ? reason || null : null }
            });
            if (!done.count) throw new Error("ALREADY_CHANGED");
            if (status !== "CANCELLED") return;
            // La sesión se descontó al agendar: al cancelar se devuelve
            const inventory = await tx.therapyInventory.findUnique({ where: { patientId: appt.patientId } });
            if (!inventory) return;
            await tx.therapyInventory.update({ where: { id: inventory.id }, data: { remaining: { increment: 1 } } });
            await tx.therapyTransaction.create({ data: { inventoryId: inventory.id, amount: 1, type: "REFUND", appointmentId: appt.id, notes: `Sesión devuelta por cancelación${reason ? `: ${reason}` : ""}` } });
        });
    } catch (error: any) {
        if (error?.message === "ALREADY_CHANGED") return fail("La cita cambió mientras tanto. Recarga la página.", 409);
        console.error("Error updating appointment status:", error);
        return fail("No se pudo actualizar la cita. Inténtalo de nuevo.", 500);
    }

    if (status === "CANCELLED") {
        const text = `cita del ${longClinicDate(appt.startTime)} fue cancelada.${reason ? ` Motivo: ${reason.replace(/\.$/, "")}.` : ""}`;
        await notify(appt.companyId, user.id, [
            [inboxOf(appt.patient.user), `Hola. ${appt.patient.user.guardianId ? `La ${text.replace(" del", ` de ${appt.patient.user.name} del`)}` : `Tu ${text}`} La sesión volvió a tu saldo; agenda otra cuando puedas.`],
            ...(user.role === "ADMIN" ? [[appt.psychologist.user.id, `La ${text} Paciente: ${appt.patient.user.name}.`] as [string, string]] : [])
        ]);
        if (appt.googleEventId) await deleteGoogleCalendarEvent(appt.googleEventId);
    }
    return NextResponse.json({ success: true });
}
