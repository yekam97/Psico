import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { fail, patientAccess, signingProfessional } from "@/lib/patient-access";
import { decryptText, encryptText } from "@/lib/clinical-crypto";
import { knownAllergies, plainText } from "@/lib/people";

type Params = { params: Promise<{ patientId: string }> };

// Notas clínicas: las lee y escribe el profesional asignado, y el administrador
// en nombre de uno (centros cuyo plan no da acceso a los profesionales).
export async function GET(_req: NextRequest, { params }: Params) {
    const access = await patientAccess((await params).patientId);
    if (!access?.staff) return fail("No tienes acceso a este paciente", 403);
    const notes = await prisma.clinicalNote.findMany({
        where: { patientId: access.patientId, companyId: access.companyId },
        include: { psychologist: { select: { user: { select: { name: true } } } } },
        orderBy: { createdAt: "desc" }
    });
    return NextResponse.json(notes.map((n) => ({ ...n, content: decryptText(n.content), mine: access.role === "ADMIN" || n.psychologistId === access.professionalId })));
}

export async function POST(req: NextRequest, { params }: Params) {
    const access = await patientAccess((await params).patientId);
    if (!access?.staff) return fail("No tienes acceso a este paciente", 403);
    const b = await req.json().catch(() => null);
    const content = typeof b?.content === "string" ? b.content.trim() : "";
    if (!content) return fail("Escribe la nota.");
    if (content.length > 20000) return fail("La nota es demasiado larga. Divídela en dos.");
    const psychologistId = await signingProfessional(access, b.psychologistId);
    if (!psychologistId) return fail("Elige un profesional asignado a este paciente.", 403);
    const amendsId = typeof b.amendsId === "string" ? b.amendsId : null;
    if (amendsId && !(await prisma.clinicalNote.findFirst({ where: { id: amendsId, patientId: access.patientId, companyId: access.companyId, voidedAt: null }, select: { id: true } }))) return fail("La nota que quieres aclarar no existe o fue anulada.", 409);

    const note = await prisma.clinicalNote.create({ data: { patientId: access.patientId, psychologistId, companyId: access.companyId, content: encryptText(content), amendsId } });
    // Una alergia dictada pasa a los datos del paciente: de ahí sale el aviso al recetar
    const told = [...content.matchAll(/^Alergia a (.+)$/gm)].map((m) => m[1].trim());
    if (told.length) {
        const profile = await prisma.profile.findUnique({ where: { id: access.patientId }, select: { allergies: true } });
        const known = knownAllergies(profile?.allergies), fresh = told.filter((x) => !plainText(known).includes(plainText(x)));
        if (fresh.length) await prisma.profile.update({ where: { id: access.patientId }, data: { allergies: [known, ...new Set(fresh)].filter(Boolean).join(", ").slice(0, 500) } });
    }
    return NextResponse.json({ ...note, content });
}
