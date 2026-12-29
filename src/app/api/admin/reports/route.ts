import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { addDaysTo, clinicDayBounds, clinicToday, longClinicDate, mondayOf } from "@/lib/timezone";

export async function GET() {
    const session = await getServerSession(authOptions);

    if (!session || (session.user as any).role !== "ADMIN") {
        return NextResponse.json({ error: "Tu sesión no tiene permiso para esto. Entra de nuevo." }, { status: 401 });
    }

    const companyId = (session.user as any).companyId;
    const monday = mondayOf(clinicToday()), sunday = addDaysTo(monday, 6);
    const weekStart = clinicDayBounds(monday).start, weekEnd = clinicDayBounds(sunday).end;

    try {
        const weeklyAppointments = await prisma.appointment.findMany({
            where: { companyId, startTime: { gte: weekStart, lte: weekEnd } },
            include: {
                patient: { include: { user: { select: { name: true } } } },
                psychologist: { include: { user: { select: { name: true } } } }
            }
        });

        const payments = await prisma.payment.findMany({ where: { companyId, voidedAt: null, createdAt: { gte: weekStart, lte: weekEnd } }, include: { patient: { select: { user: { select: { name: true } } } } }, orderBy: { createdAt: "asc" } });

        const virtual = weeklyAppointments.filter(a => a.type === "VIRTUAL").length;
        const inPerson = weeklyAppointments.filter(a => a.type === "IN_PERSON").length;
        const cancelled = weeklyAppointments.filter(a => a.status === "CANCELLED");

        const cancellationDetails = cancelled.map((a: any) => ({
            id: a.id,
            patient: a.patient.user.name,
            psychologist: a.psychologist.user.name,
            date: a.startTime,
            reason: a.cancellationReason || "No especificada"
        }));

        return NextResponse.json({
            monday, sunday,
            appointments: weeklyAppointments.sort((a, b) => a.startTime.getTime() - b.startTime.getTime()).map((a) => ({ when: longClinicDate(a.startTime), patient: a.patient.user.name, professional: a.psychologist.user.name, status: a.status, type: a.type, reason: a.cancellationReason || "" })),
            payments: payments.map((p) => ({ when: longClinicDate(p.createdAt), patient: p.patient.user.name, amount: p.amount, method: p.method, note: p.note || "" })),
            virtual,
            inPerson,
            totalCancelled: cancelled.length,
            cancellationDetails
        });
    } catch (error) {
        console.error("Error fetching reports:", error);
        return NextResponse.json({ error: "No se pudo cargar la información. Inténtalo de nuevo." }, { status: 500 });
    }
}
