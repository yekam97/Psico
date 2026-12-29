import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { clean, fail, patientAccess, signingProfessional } from "@/lib/patient-access";
import { decryptText, encryptText } from "@/lib/clinical-crypto";
import { knownAllergies, plainText } from "@/lib/people";
import type { DocumentContent, DocumentKind, Medicine } from "@/lib/documents";

type Params = { params: Promise<{ patientId: string }> };

export async function GET(req: NextRequest, { params }: Params) {
    const access = await patientAccess((await params).patientId);
    if (!access) return fail("No tienes acceso a este paciente", 403);
    if (req.nextUrl.searchParams.get("reuse")) {
        if (!access.professionalId) return NextResponse.json({ last: [], frequent: [] });
        const medicines = (d: { content: string }): Medicine[] => { try { return JSON.parse(decryptText(d.content)).medicines ?? []; } catch { return []; } };
        const mine = await prisma.clinicalDocument.findMany({ where: { companyId: access.companyId, professionalId: access.professionalId, kind: "PRESCRIPTION", voidedAt: null }, select: { patientId: true, content: true }, orderBy: { createdAt: "desc" }, take: 60 });
        // Lo que más receta este profesional, con la dosis de la última vez
        const count = new Map<string, { m: Medicine; n: number }>();
        for (const m of mine.flatMap(medicines)) { const k = plainText(m.name), x = count.get(k); if (x) x.n++; else count.set(k, { m, n: 1 }); }
        const last = mine.find((d) => d.patientId === access.patientId);
        return NextResponse.json({ last: last ? medicines(last) : [], frequent: [...count.values()].sort((a, b) => b.n - a.n).slice(0, 6).map((x) => x.m) });
    }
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
        prisma.profile.findUnique({ where: { id: professionalId }, select: { license: true, signature: true } }),
        prisma.profile.findUnique({ where: { id: access.patientId }, select: { documentNumber: true, allergies: true } })
    ]);
    if (!patient?.documentNumber) return fail("Completa primero el documento del paciente en la pestaña Datos.");
    if (kind !== "RDA" && !professional?.license) return fail("Completa tu registro profesional en Datos legales antes de emitir.");
    if (kind !== "RDA" && !professional?.signature) return fail("Falta tu firma. Guárdala en Datos legales antes de emitir.");
    // No se compara el medicamento con la alergia (penicilina y amoxicilina no se
    // escriben igual): quien receta debe leerlas y confirmarlo siempre.
    const allergies = knownAllergies(patient.allergies);
    if (kind === "PRESCRIPTION" && allergies && b.allergiesChecked !== true) return fail(`Este paciente tiene alergias registradas: ${allergies}. Confirma que las revisaste.`, 409);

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
