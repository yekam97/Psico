import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { clean, fail, patientAccess } from "@/lib/patient-access";
import { encryptBytes } from "@/lib/clinical-crypto";
import { isTooth } from "@/lib/voice/parser";

type Params = { params: Promise<{ patientId: string }> };
const MAX_BYTES = 3 * 1024 * 1024; // el navegador ya la envía reducida

// El tipo se decide por el contenido del archivo, no por lo que dice el navegador.
function sniff(b: Buffer): string | null {
    if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
    if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
    return null;
}

export async function GET(_req: NextRequest, { params }: Params) {
    const access = await patientAccess((await params).patientId);
    if (!access?.staff) return fail("No tienes acceso a este paciente", 403);
    const images = await prisma.clinicalImage.findMany({
        where: { patientId: access.patientId, companyId: access.companyId, voidedAt: null },
        select: { id: true, kind: true, toothNumber: true, caption: true, authorName: true, createdAt: true },
        orderBy: { createdAt: "desc" }
    });
    return NextResponse.json(images);
}

export async function POST(req: NextRequest, { params }: Params) {
    const access = await patientAccess((await params).patientId);
    if (!access?.staff) return fail("No tienes acceso a este paciente", 403);
    const body = await req.json().catch(() => null);
    const data = Buffer.from(typeof body?.data === "string" ? body.data : "", "base64");
    const mime = sniff(data);
    if (!mime) return fail("El archivo debe ser una imagen JPG o PNG.");
    if (data.length > MAX_BYTES) return fail("La imagen es muy pesada.");
    const toothNumber = body.toothNumber == null ? null : Number(body.toothNumber);
    if (toothNumber !== null && !isTooth(toothNumber)) return fail("Ese diente no existe en numeración FDI.");
    const image = await prisma.clinicalImage.create({
        data: {
            companyId: access.companyId, patientId: access.patientId, authorName: access.userName,
            kind: body.kind === "XRAY" ? "XRAY" : "PHOTO", toothNumber, caption: clean(body.caption, 200) || null,
            mime, data: new Uint8Array(encryptBytes(data))
        },
        select: { id: true }
    });
    return NextResponse.json(image);
}
