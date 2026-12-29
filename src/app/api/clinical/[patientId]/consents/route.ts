import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { clean, fail, patientAccess, tellPatient } from "@/lib/patient-access";
import { decryptText, encryptText } from "@/lib/clinical-crypto";

type Params = { params: Promise<{ patientId: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
    const access = await patientAccess((await params).patientId);
    if (!access) return fail("No tienes acceso a este paciente", 403);
    const forms = await prisma.consentForm.findMany({
        where: { patientId: access.patientId, companyId: access.companyId, ...(access.staff ? {} : { voidedAt: null }) },
        select: { id: true, title: true, body: true, authorName: true, signerName: true, signedAt: true, voidedAt: true, createdAt: true },
        orderBy: { createdAt: "desc" }
    });
    return NextResponse.json(forms.map((f) => ({ ...f, body: decryptText(f.body) })));
}

export async function POST(req: NextRequest, { params }: Params) {
    const access = await patientAccess((await params).patientId);
    if (!access?.staff) return fail("No tienes acceso a este paciente", 403);
    const body = await req.json().catch(() => null);
    const title = clean(body?.title, 120), text = clean(body?.body, 8000);
    if (!title || text.length < 20) return fail("Escribe el título y el texto del consentimiento.");
    const form = await prisma.consentForm.create({
        data: { companyId: access.companyId, patientId: access.patientId, authorName: access.userName, title, body: encryptText(text) }, select: { id: true }
    });
    await tellPatient(access, `Tienes un consentimiento por leer y firmar: «${title}». Ábrelo en Mi Salud.`);
    return NextResponse.json(form);
}
