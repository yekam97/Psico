import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { fail } from "@/lib/patient-access";

/** Qué le falta a un centro para poder dar su primera cita. */
export async function GET() {
    const user = (await getServerSession(authOptions))?.user as any;
    if (user?.role !== "ADMIN") return fail("No tienes permiso.", 401);
    const companyId = user.companyId;
    const [company, professional, hours, patient, assigned, balance, appointment] = await Promise.all([
        prisma.company.findUnique({ where: { id: companyId }, select: { address: true, phone: true } }),
        prisma.user.count({ where: { companyId, role: "PSYCHOLOGIST" } }),
        prisma.availability.count({ where: { companyId, isActive: true } }),
        prisma.user.count({ where: { companyId, role: "PATIENT" } }),
        prisma.patientPsychologist.count({ where: { patient: { user: { companyId } } } }),
        prisma.therapyInventory.count({ where: { patient: { user: { companyId } }, totalAssigned: { gt: 0 } } }),
        prisma.appointment.count({ where: { companyId } })
    ]);
    return NextResponse.json({ professional: !!professional, hours: !!hours, patient: !!patient && !!assigned, balance: !!balance || !!appointment, contact: !!(company?.address && company?.phone), appointment: !!appointment });
}
