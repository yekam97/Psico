import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { clean, fail, patientAccess } from "@/lib/patient-access";

// La historia clínica se conserva: una nota se anula con motivo, no se borra.
// El profesional anula las suyas; el administrador, cualquiera de su centro.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ patientId: string; noteId: string }> }) {
    const { patientId, noteId } = await params;
    const access = await patientAccess(patientId);
    if (!access?.staff) return fail("No tienes acceso a este paciente", 403);
    const reason = clean((await req.json().catch(() => null))?.reason, 200);
    if (!reason) return fail("Escribe por qué anulas la nota.");
    const done = await prisma.clinicalNote.updateMany({
        where: { id: noteId, patientId, companyId: access.companyId, voidedAt: null, ...(access.professionalId ? { psychologistId: access.professionalId } : {}) },
        data: { voidedAt: new Date(), voidedBy: access.userName, voidReason: reason }
    });
    return done.count ? NextResponse.json({ success: true }) : fail("Solo puedes anular tus propias notas.", 404);
}
