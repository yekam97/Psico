import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { fail } from "@/lib/patient-access";
import { isDate } from "@/lib/scheduling";
import { addDaysTo, clinicDayBounds, clinicToday, formatClinicTime, mondayOf } from "@/lib/timezone";

/** Citas de lunes a domingo: todas las del centro, o solo las propias del profesional. */
export async function GET(req: NextRequest) {
    const user = (await getServerSession(authOptions))?.user as any;
    if (user?.role !== "ADMIN" && user?.role !== "PSYCHOLOGIST") return fail("No tienes permiso.", 401);
    const date = req.nextUrl.searchParams.get("date");
    if (!isDate(date)) return fail("Elige una fecha.");
    const monday = mondayOf(date), sunday = addDaysTo(monday, 6);
    const list = await prisma.appointment.findMany({
        where: { companyId: user.companyId, status: { not: "CANCELLED" }, startTime: { gte: clinicDayBounds(monday).start, lte: clinicDayBounds(sunday).end }, ...(user.role === "PSYCHOLOGIST" ? { psychologistId: user.profileId } : {}) },
        select: { id: true, patientId: true, startTime: true, status: true, type: true, patient: { select: { user: { select: { name: true } } } }, psychologist: { select: { user: { select: { name: true } } } } },
        orderBy: { startTime: "asc" }
    });
    return NextResponse.json({
        monday,
        appointments: list.map((a) => ({ id: a.id, patientId: a.patientId, date: clinicToday(a.startTime), time: formatClinicTime(a.startTime), status: a.status, type: a.type, patient: a.patient.user.name || "Sin nombre", professional: a.psychologist.user.name || "Sin nombre" }))
    });
}
