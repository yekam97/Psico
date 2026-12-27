import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { fail, patientAccess } from "@/lib/patient-access";
import { tryDecrypt } from "@/lib/clinical-crypto";
import { clinicalPdf, pdfResponse } from "@/lib/pdf";
import { buildRda } from "@/lib/rda";
import type { DocumentContent, DocumentKind } from "@/lib/documents";

type Params = { params: Promise<{ id: string }> };

async function load(id: string) {
    const person = { include: { user: { select: { name: true } } } } as const;
    const doc = await prisma.clinicalDocument.findUnique({ where: { id }, include: { company: true, patient: person, professional: person } });
    const access = doc && await patientAccess(doc.patientId);
    if (!doc || !access || doc.companyId !== access.companyId) return null;
    return access.staff || (doc.kind !== "RDA" && !doc.voidedAt) ? { doc, access } : null;
}

// ?format=json entrega el borrador FHIR del RDA; sin eso, el PDF.
export async function GET(req: NextRequest, { params }: Params) {
    const found = await load((await params).id);
    if (!found) return fail("Documento no encontrado", 404);
    const { doc } = found;
    const text = tryDecrypt(doc.content);
    if (text === null) return fail("El documento está cifrado y falta la clave", 500);
    const content = JSON.parse(text) as DocumentContent;
    if (doc.kind === "RDA" && req.nextUrl.searchParams.get("format") === "json") {
        return new NextResponse(JSON.stringify(buildRda(doc, content).bundle, null, 2), {
            headers: { "Content-Type": "application/fhir+json; charset=utf-8", "Content-Disposition": `attachment; filename="rda-borrador-${doc.id}.json"`, "Cache-Control": "private, no-store" }
        });
    }
    const missing = doc.kind === "RDA" ? buildRda(doc, content).missing : [];
    return pdfResponse(await clinicalPdf({ ...doc, kind: doc.kind as DocumentKind, content, missing }), doc.kind.toLowerCase());
}

export async function DELETE(_req: NextRequest, { params }: Params) {
    const found = await load((await params).id);
    if (!found?.access.staff) return fail("Documento no encontrado", 404);
    if (found.access.role === "PSYCHOLOGIST" && found.doc.professionalId !== found.access.professionalId) return fail("Solo quien lo emitió puede anularlo", 403);
    await prisma.clinicalDocument.updateMany({ where: { id: found.doc.id, voidedAt: null }, data: { voidedAt: new Date() } });
    return NextResponse.json({ success: true });
}
