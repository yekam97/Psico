import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { fail } from "@/lib/patient-access";
import { profilesInCenter } from "@/lib/center-scope";
import { DEFAULT_MINUTES, isDate } from "@/lib/scheduling";
import { clinicDayBounds, clinicToday } from "@/lib/timezone";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** Cada profesional maneja su horario ("me"); el administrador, el de cualquiera de su centro. */
async function target(professionalId: string) {
    const user = (await getServerSession(authOptions))?.user as any;
    if (user?.role === "PSYCHOLOGIST" && user.profileId && (professionalId === "me" || professionalId === user.profileId)) return { companyId: user.companyId as string, id: user.profileId as string };
    if (user?.role === "ADMIN" && await profilesInCenter([professionalId], user.companyId, "PSYCHOLOGIST")) return { companyId: user.companyId as string, id: professionalId };
    return null;
}
type Params = { params: Promise<{ professionalId: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
    const t = await target((await params).professionalId);
    if (!t) return fail("No tienes permiso.", 401);
    const [hours, off, profile] = await Promise.all([
        prisma.availability.findMany({ where: { psychologistId: t.id, companyId: t.companyId, isActive: true }, orderBy: { startTime: "asc" } }),
        prisma.timeOff.findMany({ where: { psychologistId: t.id, companyId: t.companyId, endDate: { gte: clinicToday() } }, orderBy: { startDate: "asc" } }),
        prisma.profile.findUnique({ where: { id: t.id }, select: { sessionMinutes: true } })
    ]);
    return NextResponse.json({
        minutes: profile?.sessionMinutes || DEFAULT_MINUTES,
        blocks: hours.map((h) => ({ day: h.dayOfWeek, start: h.startTime, end: h.endTime })),
        timeOff: off.map((o) => ({ start: o.startDate, end: o.endDate }))
    });
}

export async function PUT(req: NextRequest, { params }: Params) {
    const t = await target((await params).professionalId);
    if (!t) return fail("No tienes permiso.", 401);
    const b = await req.json().catch(() => null);
    const minutes = Number(b?.minutes);
    if (!Number.isInteger(minutes) || minutes < 10 || minutes > 240) return fail("La duración debe estar entre 10 y 240 minutos.");
    if (!Array.isArray(b.blocks) || b.blocks.length > 28 || !Array.isArray(b.timeOff) || b.timeOff.length > 50) return fail("Revisa el horario.");

    const blocks = b.blocks.map((x: any) => ({ day: Number(x?.day), start: String(x?.start), end: String(x?.end) }));
    for (const x of blocks) {
        if (!Number.isInteger(x.day) || x.day < 0 || x.day > 6 || !TIME.test(x.start) || !TIME.test(x.end)) return fail("Completa todas las horas.");
        if (x.end <= x.start) return fail(`El ${DAYS[x.day]}, la hora final debe ser después de la inicial.`);
        if (blocks.some((y: any) => y !== x && y.day === x.day && y.start < x.end && y.end > x.start)) return fail(`El ${DAYS[x.day]} tiene dos jornadas que se cruzan.`);
    }
    const off = b.timeOff.map((x: any) => ({ start: x?.start, end: x?.end }));
    for (const x of off) {
        if (!isDate(x.start) || !isDate(x.end)) return fail("Completa las fechas en que no atiendes.");
        if (x.end < x.start) return fail("En los días bloqueados, la fecha final debe ser después de la inicial.");
    }

    await prisma.$transaction([
        prisma.availability.deleteMany({ where: { psychologistId: t.id, companyId: t.companyId } }),
        prisma.availability.createMany({ data: blocks.map((x: any) => ({ psychologistId: t.id, companyId: t.companyId, dayOfWeek: x.day, startTime: x.start, endTime: x.end })) }),
        prisma.timeOff.deleteMany({ where: { psychologistId: t.id, companyId: t.companyId, endDate: { gte: clinicToday() } } }),
        prisma.timeOff.createMany({ data: off.map((x: any) => ({ psychologistId: t.id, companyId: t.companyId, startDate: x.start, endDate: x.end })) }),
        prisma.profile.update({ where: { id: t.id }, data: { sessionMinutes: minutes } })
    ]);
    // Bloquear días no cancela citas: se avisa cuántas quedaron adentro
    const inside = off.length ? await prisma.appointment.count({
        where: { psychologistId: t.id, status: "SCHEDULED", startTime: { gte: new Date() }, OR: off.map((x: any) => ({ startTime: { gte: clinicDayBounds(x.start).start, lte: clinicDayBounds(x.end).end } })) }
    }) : 0;
    return NextResponse.json({ success: true, inside });
}
