import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Comprueba que la base responde y tiene las tablas y campos que usa esta
// versión. Solo lee y no devuelve ningún dato.
export async function GET() {
    try {
        await Promise.all([
            prisma.company.findFirst({ select: { taxId: true, priceList: true } }),
            prisma.profile.findFirst({ select: { whatsappOptIn: true, signature: true, sessionMinutes: true } }),
            prisma.appointment.findFirst({ select: { confirmedAt: true, whatsappSentAt: true } }),
            prisma.user.findFirst({ select: { guardianId: true } }),
            prisma.clinicalNote.findFirst({ select: { voidedAt: true, amendsId: true } }),
            prisma.timeOff.findFirst({ select: { id: true } }),
            prisma.aiUsage.findFirst({ select: { count: true } }),
            prisma.clinicalImage.findFirst({ select: { id: true } }),
            prisma.budget.findFirst({ select: { id: true } }),
            prisma.payment.findFirst({ select: { id: true } }),
            prisma.consentForm.findFirst({ select: { id: true } }),
            prisma.clinicalDocument.findFirst({ select: { id: true } })
        ]);
        return NextResponse.json({ ok: true, version: "2026-12-28b", ai: !!process.env.GEMINI_API_KEY });
    } catch (error) {
        console.error("Health check failed:", error);
        return NextResponse.json({ ok: false }, { status: 503 });
    }
}
