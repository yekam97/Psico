import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { clean, fail, patientAccess, signingProfessional } from "@/lib/patient-access";
import { encryptText } from "@/lib/clinical-crypto";
import type { DocumentContent, DocumentKind } from "@/lib/documents";

type Params = { params: Promise<{ patientId: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
    const access = await patientAccess((await params).patientId);
    if (!access) return fail("No tienes acceso a este paciente", 403);
    const documents = await prisma.clinicalDocument.findMany({
        where: { patientId: access.patientId, companyId: access.companyId, ...(access.staff ? {} : { voidedAt: null, kind: { not: "RDA" } }) },
        select: { id: true, kind: true, createdAt: true, voidedAt: true, professional: { select: { user: { select: { name: true } } } } },
        orderBy: { createdAt: "desc" }
    });
    return NextResponse.json(documents);
}

// Solo el profesional emite: una fórmula o certificado lleva su firma. El
// administrador puede consultar y descargar, no firmar por otra persona.
export async function POST(req: NextRequest, { params }: Params) {
    const access = await patientAccess((await params).patientId);
    if (!access?.staff) return fail("No tienes acceso a este paciente", 403);
    const b = await req.json().catch(() => null);
    const kind = b?.kind as DocumentKind;
    if (!["PRESCRIPTION", "CERTIFICATE", "RDA"].includes(kind)) return fail("Elige el tipo de documento.");
    const professionalId = kind === "RDA" ? await signingProfessional(access, b.professionalId) : access.professionalId;
    if (!professionalId) return fail(kind === "RDA" ? "Falta indicar el profesional." : "Solo el profesional puede emitir fórmulas y certificados.", 403);

    const [professional, patient] = await Promise.all([
        prisma.profile.findUnique({ where: { id: professionalId }, select: { license: true } }),
        prisma.profile.findUnique({ where: { id: access.patientId }, select: { documentNumber: true } })
    ]);
    if (!patient?.documentNumber) return fail("Completa primero el documento del paciente en la pestaña Datos.");
    if (kind !== "RDA" && !professional?.license) return fail("Completa tu registro profesional en Datos legales antes de emitir.");

    const code = clean(b.code, 6).toUpperCase().replace(".", "");
    if (code && !/^[A-Z]\d{2}[0-9A-Z]?$/.test(code)) return fail("El código CIE-10 no es válido. Ejemplo: K021.");
    const content: DocumentContent = { diagnosis: clean(b.diagnosis, 300), code, text: clean(b.text, 4000), reason: clean(b.reason, 1000) };
    if (kind === "PRESCRIPTION") {
        const list: unknown[] = Array.isArray(b.medicines) ? b.medicines.slice(0, 20) : [];
        content.medicines = list.map((m) => {
            const x = m as Record<string, unknown>;
            return { name: clean(x.name, 150), dose: clean(x.dose, 80), route: clean(x.route, 60), frequency: clean(x.frequency, 80), duration: clean(x.duration, 60), quantity: clean(x.quantity, 60) };
        });
        if (!content.medicines.length || content.medicines.some((m) => Object.values(m).some((v) => !v))) return fail("Completa todos los datos de cada medicamento.");
    }
    if (kind === "CERTIFICATE" && !content.text) return fail("Escribe el texto del certificado.");
    if (kind === "RDA" && (!content.diagnosis || !content.code || !content.reason)) return fail("El resumen necesita motivo, diagnóstico y código CIE-10.");

    const doc = await prisma.clinicalDocument.create({
        data: { companyId: access.companyId, patientId: access.patientId, professionalId, kind, content: encryptText(JSON.stringify(content)) }, select: { id: true }
    });
    return NextResponse.json(doc);
}
