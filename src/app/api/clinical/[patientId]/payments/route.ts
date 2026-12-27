import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { clean, fail, patientAccess } from "@/lib/patient-access";

const METHODS = ["CASH", "CARD", "TRANSFER", "OTHER"];

// Deja constancia de un pago ya recibido. No mueve dinero.
export async function POST(req: NextRequest, { params }: { params: Promise<{ patientId: string }> }) {
    const access = await patientAccess((await params).patientId);
    if (access?.role !== "ADMIN") return fail("Solo el administrador registra pagos", 403);
    const body = await req.json().catch(() => null);
    const amount = Number(body?.amount);
    if (!Number.isInteger(amount) || amount <= 0 || amount > 1_000_000_000) return fail("Escribe un valor en pesos, sin decimales.");
    if (!METHODS.includes(body.method)) return fail("Elige el medio de pago.");
    const payment = await prisma.payment.create({
        data: { companyId: access.companyId, patientId: access.patientId, authorName: access.userName, amount, method: body.method, note: clean(body.note, 200) || null }
    });
    return NextResponse.json(payment);
}
