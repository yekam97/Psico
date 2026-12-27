import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import prisma from "@/lib/prisma";
import { clean, fail, patientAccess } from "@/lib/patient-access";
import { encryptText, tryDecrypt } from "@/lib/clinical-crypto";
import { consentPdf, pdfResponse } from "@/lib/pdf";
import { isSignature } from "@/lib/signature";

type Params = { params: Promise<{ id: string }> };

async function load(id: string) {
    const form = await prisma.consentForm.findUnique({ where: { id }, include: { company: true, patient: { include: { user: { select: { name: true } } } } } });
    const access = form && await patientAccess(form.patientId);
    return form && access && form.companyId === access.companyId ? { form, access } : null;
}

export async function GET(_req: NextRequest, { params }: Params) {
    const found = await load((await params).id);
    if (!found) return fail("Consentimiento no encontrado", 404);
    const { form } = found;
    const body = tryDecrypt(form.body), signature = form.signature && tryDecrypt(form.signature);
    if (body === null || (form.signature && !signature)) return fail("El documento está cifrado y falta la clave", 500);
    return pdfResponse(await consentPdf({ ...form, body, signature, patientName: form.patient.user.name || "Sin nombre" }), "consentimiento");
}

// Firma. Una vez firmado no se puede volver a firmar ni cambiar el texto.
export async function POST(req: NextRequest, { params }: Params) {
    const found = await load((await params).id);
    if (!found) return fail("Consentimiento no encontrado", 404);
    const { form, access } = found;
    const input = await req.json().catch(() => null);
    const signerName = clean(input?.signerName, 120), signerId = clean(input?.signerId, 30);
    if (!signerName || !signerId) return fail("Escribe el nombre y el documento de quien firma.");
    if (!isSignature(input?.signature)) return fail("Falta la firma.");
    const body = tryDecrypt(form.body);
    if (body === null) return fail("El documento está cifrado y falta la clave", 500);
    const signedAt = new Date();
    // Huella de lo firmado: permite detectar si algo cambia después
    const contentHash = crypto.createHash("sha256").update(JSON.stringify([form.id, form.title, body, signerName, signerId, input.signature, signedAt.toISOString()])).digest("hex");
    const done = await prisma.consentForm.updateMany({
        where: { id: form.id, signedAt: null, voidedAt: null },
        data: {
            signerName, signerId, signature: encryptText(input.signature), signedAt, contentHash,
            signedBy: `${access.userName} (${access.staff ? "equipo del centro" : "paciente"})`,
            ipAddress: req.headers.get("x-forwarded-for")?.split(",")[0].trim() || null
        }
    });
    return done.count ? NextResponse.json({ success: true }) : fail("Este consentimiento ya fue firmado o anulado.", 409);
}

export async function DELETE(_req: NextRequest, { params }: Params) {
    const found = await load((await params).id);
    if (!found?.access.staff) return fail("Consentimiento no encontrado", 404);
    await prisma.consentForm.updateMany({ where: { id: found.form.id, voidedAt: null }, data: { voidedAt: new Date() } });
    return NextResponse.json({ success: true });
}
