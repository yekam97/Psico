import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { clean, fail, patientAccess } from "@/lib/patient-access";
import { DOCUMENT_TYPES } from "@/lib/documents";

type Params = { params: Promise<{ patientId: string }> };
const FIELDS = { documentType: true, documentNumber: true, birthDate: true, sex: true, address: true, municipality: true, insurer: true, allergies: true, phone: true, whatsappOptIn: true };

export async function GET(_req: NextRequest, { params }: Params) {
    const access = await patientAccess((await params).patientId);
    if (!access) return fail("No tienes acceso a este paciente", 403);
    return NextResponse.json(await prisma.profile.findUnique({ where: { id: access.patientId }, select: FIELDS }));
}

export async function PUT(req: NextRequest, { params }: Params) {
    const access = await patientAccess((await params).patientId);
    if (!access) return fail("No tienes acceso a este paciente", 403);
    const b = await req.json().catch(() => null);
    const birthDate = clean(b?.birthDate, 10), documentType = clean(b?.documentType, 4), sex = clean(b?.sex, 1);
    if (birthDate && (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || isNaN(Date.parse(birthDate)) || Date.parse(birthDate) > Date.now())) return fail("Revisa la fecha de nacimiento.");
    if (documentType && !(documentType in DOCUMENT_TYPES)) return fail("Elige el tipo de documento.");
    if (sex && !["M", "F"].includes(sex)) return fail("Elige el sexo que aparece en el documento.");
    const text = (k: string, max: number) => clean(b?.[k], max) || null;
    await prisma.profile.update({
        where: { id: access.patientId },
        data: {
            documentType: documentType || null, documentNumber: text("documentNumber", 30), birthDate: birthDate || null, sex: sex || null,
            address: text("address", 200), municipality: text("municipality", 100), insurer: text("insurer", 100), allergies: text("allergies", 500),
            phone: text("phone", 30), whatsappOptIn: b?.whatsappOptIn === true
        }
    });
    return NextResponse.json({ success: true });
}
