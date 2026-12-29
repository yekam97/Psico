import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { formatInTimeZone } from "date-fns-tz";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { CLINIC_TIMEZONE, clinicDayBounds, dayOfWeekForDateString } from "@/lib/timezone";

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

// Cifras de un mes, calculadas con las citas reales del centro.
export async function GET(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || (session.user as any).role !== "ADMIN") {
        return NextResponse.json({ error: "Tu sesión no tiene permiso para esto. Entra de nuevo." }, { status: 401 });
    }
    const companyId = (session.user as any).companyId;
    const month = req.nextUrl.searchParams.get("month") || formatInTimeZone(new Date(), CLINIC_TIMEZONE, "yyyy-MM");
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
        return NextResponse.json({ error: "Mes no válido" }, { status: 400 });
    }

    const [year, m] = month.split("-").map(Number);
    const days = Array.from({ length: new Date(Date.UTC(year, m, 0)).getUTCDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
    const range = { gte: clinicDayBounds(days[0]).start, lte: clinicDayBounds(days[days.length - 1]).end };

    try {
        const [appointments, newPatients, availability, income] = await Promise.all([
            (prisma as any).appointment.findMany({
                where: { companyId, startTime: range },
                select: { startTime: true, endTime: true, status: true, type: true, psychologistId: true, psychologist: { select: { user: { select: { name: true } } } } }
            }),
            prisma.user.count({ where: { companyId, role: "PATIENT", createdAt: range } }),
            prisma.availability.findMany({ where: { companyId, isActive: true } }),
            prisma.payment.aggregate({ where: { companyId, voidedAt: null, createdAt: range }, _sum: { amount: true }, _count: true })
        ]);

        const now = new Date();
        const status = { completed: 0, upcoming: 0, unclosed: 0, cancelled: 0, noshow: 0 };
        const weekdays = [0, 0, 0, 0, 0, 0, 0]; // domingo a sábado
        const professionals: Record<string, { name: string; total: number; noshow: number }> = {};
        let virtual = 0, booked = 0;

        for (const a of appointments) {
            if (a.status === "CANCELLED") { status.cancelled++; continue; }
            if (a.status === "COMPLETED") status.completed++;
            else if (a.status === "NOSHOW") status.noshow++;
            else if (a.endTime < now) status.unclosed++;
            else status.upcoming++;
            if (a.type === "VIRTUAL") virtual++;
            booked += (a.endTime.getTime() - a.startTime.getTime()) / 60000;
            weekdays[dayOfWeekForDateString(formatInTimeZone(a.startTime, CLINIC_TIMEZONE, "yyyy-MM-dd"))]++;
            const p = professionals[a.psychologistId] ??= { name: a.psychologist.user.name || "Sin nombre", total: 0, noshow: 0 };
            p.total++;
            if (a.status === "NOSHOW") p.noshow++;
        }

        const open = days.reduce((sum, d) => {
            const dow = dayOfWeekForDateString(d);
            return sum + availability.filter((v) => v.dayOfWeek === dow).reduce((s, v) => s + Math.max(0, minutes(v.endTime) - minutes(v.startTime)), 0);
        }, 0);

        return NextResponse.json({
            month,
            total: appointments.length,
            attended: appointments.length - status.cancelled,
            income: income._sum.amount ?? 0, payments: income._count,
            status, virtual, weekdays, newPatients,
            // null: ningún profesional ha configurado su horario
            occupancy: open ? Math.min(100, Math.round((booked / open) * 100)) : null,
            professionals: Object.values(professionals).sort((a, b) => b.total - a.total)
        });
    } catch (error) {
        console.error("Error fetching month stats:", error);
        return NextResponse.json({ error: "Error al cargar las estadísticas" }, { status: 500 });
    }
}
