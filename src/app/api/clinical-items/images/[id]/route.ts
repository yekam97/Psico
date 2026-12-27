import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { fail, patientAccess } from "@/lib/patient-access";
import { decryptBytes } from "@/lib/clinical-crypto";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
    const image = await prisma.clinicalImage.findUnique({ where: { id: (await params).id } });
    const access = image && !image.voidedAt ? await patientAccess(image.patientId) : null;
    if (!image || !access?.staff || image.companyId !== access.companyId) return fail("Imagen no encontrada", 404);
    const data = decryptBytes(Buffer.from(image.data));
    if (!data) return fail("La imagen está cifrada y falta la clave", 500);
    return new NextResponse(new Uint8Array(data), {
        headers: { "Content-Type": image.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" }
    });
}

// Se anula, no se borra: la historia clínica debe conservarse.
export async function DELETE(_req: NextRequest, { params }: Params) {
    const image = await prisma.clinicalImage.findUnique({ where: { id: (await params).id }, select: { id: true, patientId: true, companyId: true } });
    const access = image && await patientAccess(image.patientId);
    if (!image || !access?.staff || image.companyId !== access.companyId) return fail("Imagen no encontrada", 404);
    await prisma.clinicalImage.updateMany({ where: { id: image.id, voidedAt: null }, data: { voidedAt: new Date() } });
    return NextResponse.json({ success: true });
}
