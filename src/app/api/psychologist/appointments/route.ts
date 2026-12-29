import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { fail } from "@/lib/patient-access";
import { addDaysTo, clinicDayBounds, clinicToday } from "@/lib/timezone";

/** Citas de hoy (hora de Colombia) y de los próximos 30 días del profesional. */
export async function GET() {
    const user = (await getServerSession(authOptions))?.user as any;
    if (user?.role !== "PSYCHOLOGIST" || !user.profileId) return fail("Entra con tu cuenta de profesional.", 401);
    const today = clinicToday(), { start, end } = clinicDayBounds(today), mine = { psychologistId: user.profileId, companyId: user.companyId };
    const select = { id: true, patientId: true, startTime: true, endTime: true, status: true, type: true, meetingLink: true, confirmedAt: true, notes: true, patient: { select: { allergies: true, therapyInventory: { select: { remaining: true } }, user: { select: { name: true } } } } } as const;
    try {
        const [daily, upcoming, unclosed, hours] = await Promise.all([
            prisma.appointment.findMany({ where: { ...mine, startTime: { gte: start, lte: end } }, select, orderBy: { startTime: "asc" } }),
            prisma.appointment.findMany({ where: { ...mine, status: "SCHEDULED", startTime: { gt: end, lte: clinicDayBounds(addDaysTo(today, 30)).end } }, select, orderBy: { startTime: "asc" } }),
            prisma.appointment.count({ where: { ...mine, status: "SCHEDULED", startTime: { lt: start } } }),
            prisma.availability.count({ where: { psychologistId: user.profileId, isActive: true } })
        ]);
        return NextResponse.json({ today, daily, upcoming, unclosed, hasSchedule: hours > 0 });
    } catch (error) {
        console.error("Error fetching psychologist appointments:", error);
        return fail("No se pudo cargar tu agenda. Inténtalo de nuevo.", 500);
    }
}
