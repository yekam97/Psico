import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { fail } from "@/lib/patient-access";
import { clinicToday } from "@/lib/timezone";
import { sessionLabel } from "@/lib/specialty";

// Inicio del paciente: citas, saldo, lo que tiene pendiente y cómo contactar al
// centro. `profileId` es el del hijo cuando un acudiente lo está viendo.
export async function GET() {
    const user = (await getServerSession(authOptions))?.user as any;
    if (user?.role !== "PATIENT" || !user.profileId) return fail("Entra con tu cuenta de paciente.", 401);
    const { companyId, profileId } = user, mine = { patientId: profileId, companyId };
    try {
        const [profile, appointments, company, consents, budgets, waitlist, people, assigned] = await Promise.all([
            prisma.profile.findUnique({ where: { id: profileId }, select: { therapyInventory: { select: { remaining: true } } } }),
            prisma.appointment.findMany({
                where: mine, orderBy: { startTime: "desc" }, take: 100,
                select: { id: true, startTime: true, endTime: true, status: true, type: true, meetingLink: true, confirmedAt: true, cancellationReason: true, psychologistId: true, psychologist: { select: { user: { select: { name: true } } } } }
            }),
            prisma.company.findUnique({ where: { id: companyId }, select: { name: true, address: true, phone: true, specialty: true } }),
            prisma.consentForm.count({ where: { ...mine, signedAt: null, voidedAt: null } }),
            prisma.budget.count({ where: { ...mine, status: "SENT" } }),
            prisma.waitlist.findMany({ where: mine, orderBy: { createdAt: "asc" } }),
            prisma.user.findMany({ where: { guardianId: user.id, companyId }, select: { name: true, profile: { select: { id: true } } }, orderBy: { name: "asc" } }),
            prisma.patientPsychologist.findMany({ where: { patientId: profileId }, select: { psychologist: { select: { id: true, user: { select: { name: true } } } } } })
        ]);
        if (!profile) return fail("No encontramos tu perfil.", 404);
        const names = new Map(assigned.map((a) => [a.psychologist.id, a.psychologist.user.name]));
        return NextResponse.json({
            therapyBalance: profile.therapyInventory?.remaining || 0,
            sessions: sessionLabel(company?.specialty),
            appointments, center: company, pending: { consents, budgets }, hasProfessional: assigned.length > 0,
            waitlist: waitlist.map((w) => ({ id: w.id, psychologistId: w.psychologistId, professional: names.get(w.psychologistId) || "tu profesional", date: w.preferredDate ? clinicToday(w.preferredDate) : null })),
            people: people.map((p) => ({ id: p.profile?.id, name: p.name })), viewing: user.actingName ? { id: profileId, name: user.actingName } : null
        });
    } catch (error) {
        console.error("Error fetching patient dashboard:", error);
        return fail("No se pudo cargar tu información. Inténtalo de nuevo.", 500);
    }
}
