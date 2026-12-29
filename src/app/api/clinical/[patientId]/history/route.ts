import { NextRequest } from "next/server";
import prisma from "@/lib/prisma";
import { fail, patientAccess } from "@/lib/patient-access";
import { decryptText } from "@/lib/clinical-crypto";
import { historyPdf, pdfResponse } from "@/lib/pdf";

/** Historia completa en PDF, para entregarla cuando el paciente la pide. Solo el equipo del centro. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ patientId: string }> }) {
    const access = await patientAccess((await params).patientId);
    if (!access?.staff) return fail("No tienes acceso a este paciente", 403);
    const where = { patientId: access.patientId, companyId: access.companyId }, by = { select: { user: { select: { name: true } } } }, orderBy = { createdAt: "asc" as const };
    const [company, patient, notes, teeth, eyes] = await Promise.all([
        prisma.company.findUniqueOrThrow({ where: { id: access.companyId } }),
        prisma.profile.findUniqueOrThrow({ where: { id: access.patientId }, include: { user: { select: { name: true } } } }),
        prisma.clinicalNote.findMany({ where, include: { psychologist: by }, orderBy }),
        prisma.toothRecord.findMany({ where, include: { doctor: by }, orderBy }),
        prisma.optometryRecord.findMany({ where, include: { doctor: by }, orderBy })
    ]);
    const eye = (r: (typeof eyes)[number], k: "od" | "os") => [["esfera", r[`${k}Sphere`]], ["cilindro", r[`${k}Cylinder`]], ["eje", r[`${k}Axis`]], ["agudeza", r[`${k}VisualAcuity`]]].filter(([, v]) => v).map(([l, v]) => `${l} ${v}`).join(", ");
    const entries = [
        ...notes.map((n) => ({ at: n.createdAt, by: n.psychologist.user.name, title: n.amendsId ? `Aclaración a la nota ${n.amendsId.slice(-6)}` : `Nota ${n.id.slice(-6)}`, text: decryptText(n.content), voided: n.voidedAt ? `Anulada por ${n.voidedBy}. Motivo: ${n.voidReason}` : null })),
        ...teeth.map((t) => ({ at: t.createdAt, by: t.doctor.user.name, title: `Diente ${t.toothNumber}`, text: decryptText(t.procedure), voided: null })),
        ...eyes.map((r) => ({ at: r.createdAt, by: r.doctor.user.name, title: "Examen de optometría", text: [`Ojo derecho: ${eye(r, "od") || "sin dato"}`, `Ojo izquierdo: ${eye(r, "os") || "sin dato"}`, r.notes ? decryptText(r.notes) : ""].filter(Boolean).join("\n"), voided: null }))
    ].sort((a, b) => a.at.getTime() - b.at.getTime());
    return pdfResponse(await historyPdf({ company, patient, entries }), `historia-${access.patientId.slice(-6)}`);
}
