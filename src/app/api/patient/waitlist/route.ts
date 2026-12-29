import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { clinicDayBounds } from "@/lib/timezone";

// El paciente pide un espacio para un día en que su profesional está lleno.
export async function POST(req: NextRequest) {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    if (!user || user.role !== "PATIENT" || !user.profileId) {
        return NextResponse.json({ error: "Tu sesión no tiene permiso para esto. Entra de nuevo." }, { status: 401 });
    }
    const { psychologistId, date } = await req.json();
    if (!psychologistId || !/^\d{4}-\d{2}-\d{2}$/.test(date || "")) {
        return NextResponse.json({ error: "Faltan datos" }, { status: 400 });
    }

    try {
        const assigned = await (prisma as any).patientPsychologist.findFirst({ where: { patientId: user.profileId, psychologistId } });
        if (!assigned) {
            return NextResponse.json({ error: "Ese profesional no está asignado a ti" }, { status: 403 });
        }
        const entry = { companyId: user.companyId, patientId: user.profileId, psychologistId, preferredDate: clinicDayBounds(date).start };
        const existing = await (prisma as any).waitlist.findFirst({ where: entry });
        if (!existing) await (prisma as any).waitlist.create({ data: entry });
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Error joining waitlist:", error);
        return NextResponse.json({ error: "No se pudo guardar tu solicitud" }, { status: 500 });
    }
}

/** Salirse de la lista. */
export async function DELETE(req: NextRequest) {
    const user = (await getServerSession(authOptions))?.user as any;
    if (user?.role !== "PATIENT" || !user.profileId) return NextResponse.json({ error: "Entra con tu cuenta de paciente." }, { status: 401 });
    const id = req.nextUrl.searchParams.get("id") || "";
    await prisma.waitlist.deleteMany({ where: { id, patientId: user.profileId, companyId: user.companyId } });
    return NextResponse.json({ success: true });
}
