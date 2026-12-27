import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { clean, fail } from "@/lib/patient-access";
import { DOCUMENT_TYPES } from "@/lib/documents";
import { isSignature } from "@/lib/signature";
import { CONDITIONS } from "@/lib/voice/parser";

const CENTER = { taxId: true, habilitationCode: true, address: true, phone: true, priceList: true };
const OWN = { documentType: true, documentNumber: true, license: true, specialty: true, signature: true };

// Datos que salen en los documentos: del centro (administrador) o propios (profesional).
export async function GET() {
    const user = (await getServerSession(authOptions))?.user as any;
    if (user?.role === "ADMIN") return NextResponse.json(await prisma.company.findUnique({ where: { id: user.companyId }, select: CENTER }));
    if (user?.role === "PSYCHOLOGIST" && user.profileId) return NextResponse.json(await prisma.profile.findUnique({ where: { id: user.profileId }, select: OWN }));
    return fail("Unauthorized", 401);
}

export async function PUT(req: NextRequest) {
    const user = (await getServerSession(authOptions))?.user as any;
    const b = await req.json().catch(() => null);
    const text = (k: string, max: number) => clean(b?.[k], max) || null;
    if (user?.role === "ADMIN") {
        const priceList: Record<string, number> = {};
        for (const c of CONDITIONS) {
            const v = b?.priceList?.[c];
            if (v == null || v === "") continue;
            if (!Number.isInteger(Number(v)) || Number(v) < 0 || Number(v) > 100_000_000) return fail(`Revisa el precio de ${c}.`);
            priceList[c] = Number(v);
        }
        await prisma.company.update({ where: { id: user.companyId }, data: { taxId: text("taxId", 30), habilitationCode: text("habilitationCode", 30), address: text("address", 200), phone: text("phone", 40), priceList } });
        return NextResponse.json({ success: true });
    }
    if (user?.role === "PSYCHOLOGIST" && user.profileId) {
        const documentType = text("documentType", 4);
        if (documentType && !(documentType in DOCUMENT_TYPES)) return fail("Elige el tipo de documento.");
        if (b?.signature && !isSignature(b.signature)) return fail("La firma no es válida. Dibújala de nuevo.");
        await prisma.profile.update({ where: { id: user.profileId }, data: { documentType, documentNumber: text("documentNumber", 30), license: text("license", 40), specialty: text("specialty", 80), signature: b?.signature || null } });
        return NextResponse.json({ success: true });
    }
    return fail("Unauthorized", 401);
}
