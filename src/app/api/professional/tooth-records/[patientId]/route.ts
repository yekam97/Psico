import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { decryptText, encryptText } from "@/lib/clinical-crypto";
import { hasModule, PLAN_MODULES } from "@/lib/specialty";

// Odontogram entries — same assignment/company guard pattern as clinical
// notes (src/app/api/psychologist/notes/[patientId]/route.ts), just under a
// specialty-neutral path since any PSYCHOLOGIST-role professional at a
// dental/orthodontic company can use it, not only psychologists. ADMIN can
// also read/write on behalf of a professional without portal access (see
// User.portalAccess) — same reasoning as the clinical notes route.

export async function GET(req: NextRequest, { params }: { params: Promise<{ patientId: string }> }) {
    const session = await getServerSession(authOptions);
    const { patientId } = await params;
    const role = (session?.user as any)?.role;

    if (!session || (role !== "PSYCHOLOGIST" && role !== "ADMIN")) {
        return NextResponse.json({ error: "Tu sesión no tiene permiso para esto. Entra de nuevo." }, { status: 401 });
    }

    const companyId = (session.user as any).companyId;

    try {
        if (role === "PSYCHOLOGIST") {
            const doctorId = (session.user as any).profileId;
            const assignment = await prisma.patientPsychologist.findFirst({
                where: { patientId, psychologistId: doctorId }
            });
            if (!assignment) {
                return NextResponse.json({ error: "Ese paciente no está asignado a ti." }, { status: 403 });
            }
        } else {
            const patient = await prisma.profile.findFirst({
                where: { id: patientId, user: { companyId } }
            });
            if (!patient) {
                return NextResponse.json({ error: "Paciente no encontrado." }, { status: 404 });
            }
        }

        const records = await prisma.toothRecord.findMany({
            where: { patientId, companyId },
            include: {
                doctor: { include: { user: { select: { name: true } } } }
            },
            orderBy: { createdAt: "desc" }
        });

        return NextResponse.json(records.map((r: any) => ({ ...r, procedure: decryptText(r.procedure) })));
    } catch (error) {
        console.error("Error fetching tooth records:", error);
        return NextResponse.json({ error: "No se pudo cargar la información. Inténtalo de nuevo." }, { status: 500 });
    }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ patientId: string }> }) {
    const session = await getServerSession(authOptions);
    const { patientId } = await params;
    const { toothNumber, procedure, appointmentId, psychologistId: attributedToId } = await req.json();
    const role = (session?.user as any)?.role;

    if (!session || (role !== "PSYCHOLOGIST" && role !== "ADMIN")) {
        return NextResponse.json({ error: "Tu sesión no tiene permiso para esto. Entra de nuevo." }, { status: 401 });
    }

    if (!toothNumber || !procedure?.trim()) {
        return NextResponse.json({ error: "Falta el diente o la descripción del procedimiento" }, { status: 400 });
    }

    const companyId = (session.user as any).companyId;
    let doctorId: string;

    try {
        const company = await (prisma.company as any).findUnique({
            where: { id: companyId },
            select: { plan: { select: { modules: true } } }
        });

        if (!hasModule(company?.plan?.modules ?? null, PLAN_MODULES.ODONTOGRAM)) {
            return NextResponse.json({ error: "Tu plan actual no incluye el módulo de Odontograma." }, { status: 403 });
        }

        if (role === "PSYCHOLOGIST") {
            doctorId = (session.user as any).profileId;
            const assignment = await prisma.patientPsychologist.findFirst({
                where: { patientId, psychologistId: doctorId }
            });
            if (!assignment) {
                return NextResponse.json({ error: "Ese paciente no está asignado a ti." }, { status: 403 });
            }
        } else {
            if (!attributedToId) {
                return NextResponse.json({ error: "Falta indicar el profesional" }, { status: 400 });
            }
            const assignment = await (prisma as any).patientPsychologist.findFirst({
                where: { patientId, psychologistId: attributedToId },
                include: { psychologist: { include: { user: { select: { companyId: true } } } } }
            });
            if (!assignment || assignment.psychologist.user.companyId !== companyId) {
                return NextResponse.json({ error: "Ese profesional no está asignado a este paciente" }, { status: 403 });
            }
            doctorId = attributedToId;
        }

        const record = await prisma.toothRecord.create({
            data: {
                patientId,
                doctorId,
                companyId,
                toothNumber: Number(toothNumber),
                procedure: encryptText(procedure.trim()),
                appointmentId: appointmentId || null
            }
        });

        return NextResponse.json({ ...record, procedure: procedure.trim() });
    } catch (error) {
        console.error("Error creating tooth record:", error);
        return NextResponse.json({ error: "No se pudo guardar el hallazgo. Inténtalo de nuevo." }, { status: 500 });
    }
}
