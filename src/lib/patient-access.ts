import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "./auth-options";
import prisma from "./prisma";
import { inboxOf } from "./people";
import { notify } from "./scheduling";

export interface Access {
    role: "ADMIN" | "PSYCHOLOGIST" | "PATIENT";
    userId: string; userName: string; companyId: string; patientId: string;
    /** Perfil del profesional que tiene la sesión; null para administrador y paciente. */
    professionalId: string | null;
    staff: boolean;
}
export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * Regla única para todo lo clínico: el administrador ve a los pacientes de su
 * centro, el profesional a sus asignados y el paciente solo lo suyo.
 */
export async function patientAccess(patientId: string): Promise<Access | null> {
    const user = (await getServerSession(authOptions))?.user as { id: string; name?: string; role: string; companyId: string; profileId?: string } | undefined;
    if (!user?.companyId) return null;
    const patient = await prisma.profile.findFirst({ where: { id: patientId, user: { companyId: user.companyId, role: "PATIENT" } }, select: { id: true } });
    if (!patient) return null;
    const base = { userId: user.id, userName: user.name || "Sin nombre", companyId: user.companyId, patientId };
    if (user.role === "ADMIN") return { ...base, role: "ADMIN", professionalId: null, staff: true };
    if (!user.profileId) return null;
    if (user.role === "PATIENT") return user.profileId === patientId ? { ...base, role: "PATIENT", professionalId: null, staff: false } : null;
    if (user.role !== "PSYCHOLOGIST") return null;
    const assigned = await prisma.patientPsychologist.findFirst({ where: { patientId, psychologistId: user.profileId }, select: { id: true } });
    return assigned ? { ...base, role: "PSYCHOLOGIST", professionalId: user.profileId, staff: true } : null;
}

/** El profesional que firma: el de la sesión, o el que indica el administrador si está asignado. */
export async function signingProfessional(access: Access, requested: unknown): Promise<string | null> {
    if (access.professionalId) return access.professionalId;
    if (access.role !== "ADMIN" || typeof requested !== "string") return null;
    const assigned = await prisma.patientPsychologist.findFirst({
        where: { patientId: access.patientId, psychologistId: requested, psychologist: { user: { companyId: access.companyId } } }, select: { id: true }
    });
    return assigned ? requested : null;
}
/** Avisa al paciente (o a su acudiente) que tiene algo por revisar en Mi Salud. */
export async function tellPatient(access: Access, content: string) {
    const user = (await prisma.profile.findUnique({ where: { id: access.patientId }, select: { user: { select: { id: true, name: true, guardianId: true } } } }))?.user;
    if (user) await notify(access.companyId, access.userId, [[inboxOf(user), `${user.guardianId ? `${user.name}: ` : ""}${content}`]]);
}
export const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
