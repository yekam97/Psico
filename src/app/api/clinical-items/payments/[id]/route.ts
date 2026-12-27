import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { fail, patientAccess } from "@/lib/patient-access";

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const payment = await prisma.payment.findUnique({ where: { id: (await params).id } });
    const access = payment && await patientAccess(payment.patientId);
    if (!payment || access?.role !== "ADMIN" || payment.companyId !== access.companyId) return fail("Pago no encontrado", 404);
    await prisma.payment.updateMany({ where: { id: payment.id, voidedAt: null }, data: { voidedAt: new Date() } });
    return NextResponse.json({ success: true });
}
