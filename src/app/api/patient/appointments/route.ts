import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { fail } from "@/lib/patient-access";
import { bookAppointment, BookingError } from "@/lib/scheduling";

export async function POST(req: NextRequest) {
    const user = (await getServerSession(authOptions))?.user as any;
    if (user?.role !== "PATIENT" || !user.profileId) return fail("Entra con tu cuenta de paciente.", 401);
    const b = await req.json().catch(() => null);
    const [date, time] = String(b?.startTime ?? "").split("T");
    if (typeof b?.psychologistId !== "string" || !time) return fail("Elige el profesional, el día y la hora.");

    try {
        const assigned = await prisma.patientPsychologist.findFirst({ where: { patientId: user.profileId, psychologistId: b.psychologistId }, select: { id: true } });
        if (!assigned) return fail("Ese profesional no está asignado a ti", 403);
        return NextResponse.json(await bookAppointment({
            companyId: user.companyId, patientId: user.profileId, psychologistId: b.psychologistId, date, time: time.slice(0, 5), type: b.type,
            notes: "Cita agendada por el paciente", byUserId: user.id, by: "patient"
        }));
    } catch (error) {
        if (error instanceof BookingError) return fail(error.message, error.status);
        console.error("Error creating patient appointment:", error);
        return fail("No se pudo agendar la cita. Inténtalo de nuevo.", 500);
    }
}
