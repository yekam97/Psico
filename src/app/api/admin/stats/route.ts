import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { addDaysTo, clinicDayBounds, clinicMonthBounds, clinicToday, mondayOf } from "@/lib/timezone";

export async function GET() {
    const session = await getServerSession(authOptions);

    if (!session || (session.user as any).role !== "ADMIN") {
        return NextResponse.json({ error: "Tu sesión no tiene permiso para esto. Entra de nuevo." }, { status: 401 });
    }

    const companyId = (session.user as any).companyId;
    const today = clinicToday(), thisMonth = today.slice(0, 7), monday = mondayOf(today);
    const { start: currentMonthStart, end: currentMonthEnd } = clinicMonthBounds(thisMonth);
    const { start: prevMonthStart, end: prevMonthEnd } = clinicMonthBounds(thisMonth, -1);
    const { start: todayStart, end: todayEnd } = clinicDayBounds(today);
    const weekStart = clinicDayBounds(monday).start, weekEnd = clinicDayBounds(addDaysTo(monday, 6)).end;

    try {
        // 1. Total Appointments (Current Month)
        const currentMonthAppointments = await prisma.appointment.count({
            where: { companyId, startTime: { gte: currentMonthStart, lte: currentMonthEnd } }
        });

        const prevMonthAppointments = await prisma.appointment.count({
            where: { companyId, startTime: { gte: prevMonthStart, lte: prevMonthEnd } }
        });

        // 2. Active Patients Count
        const totalPatients = await prisma.user.count({
            where: { companyId, role: "PATIENT" }
        });

        const prevMonthPatients = await prisma.user.count({
            where: { companyId, role: "PATIENT", createdAt: { lte: prevMonthEnd } }
        });

        // 3. Today's Appointments
        const todayAppointments = await prisma.appointment.count({
            where: { companyId, status: { not: "CANCELLED" }, startTime: { gte: todayStart, lte: todayEnd } }
        });

        // 4. Weekly Cancellations with details
        const cancelledAppointments = await (prisma as any).appointment.findMany({
            where: {
                companyId,
                status: "CANCELLED",
                startTime: { gte: weekStart, lte: weekEnd }
            },
            include: {
                patient: { include: { user: { select: { name: true } } } },
                psychologist: { include: { user: { select: { name: true } } } }
            },
            orderBy: { startTime: "desc" },
            take: 20
        });

        const cancellationDetails = cancelledAppointments.map((a: any) => ({
            id: a.id,
            patient: a.patient?.user?.name || "Desconocido",
            psychologist: a.psychologist?.user?.name || "Desconocido",
            date: a.startTime,
            reason: a.cancellationReason || "No especificada"
        }));

        // 5. Chart Data (Last 3 Months)
        const chartData = [];
        for (let i = 2; i >= 0; i--) {
            const { month, start: mStart, end: mEnd } = clinicMonthBounds(thisMonth, -i);
            const count = await prisma.appointment.count({
                where: { companyId, startTime: { gte: mStart, lte: mEnd } }
            });
            chartData.push({ month: new Date(`${month}-15T12:00:00Z`).toLocaleDateString("es-CO", { month: "short", timeZone: "UTC" }), appointments: count });
        }

        // 6. Growth Calculations
        const patientGrowth = prevMonthPatients === 0 ? 0
            : ((totalPatients - prevMonthPatients) / prevMonthPatients) * 100;
        const appointmentGrowth = prevMonthAppointments === 0 ? 0
            : ((currentMonthAppointments - prevMonthAppointments) / prevMonthAppointments) * 100;

        return NextResponse.json({
            monthAppointments: currentMonthAppointments,
            totalPatients,
            todayAppointments,
            totalCancelled: cancelledAppointments.length,
            cancellationDetails,
            patientGrowth: Math.round(patientGrowth * 10) / 10,
            appointmentGrowth: Math.round(appointmentGrowth * 10) / 10,
            chartData
        });
    } catch (error) {
        console.error("Error fetching stats:", error);
        return NextResponse.json({ error: "No se pudo cargar la información. Inténtalo de nuevo." }, { status: 500 });
    }
}
