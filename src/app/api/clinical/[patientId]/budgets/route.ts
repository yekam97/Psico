import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { clean, fail, patientAccess, tellPatient } from "@/lib/patient-access";
import { isTooth } from "@/lib/voice/parser";

type Params = { params: Promise<{ patientId: string }> };

// Presupuestos y pagos del paciente, con el saldo ya calculado.
export async function GET(_req: NextRequest, { params }: Params) {
    const access = await patientAccess((await params).patientId);
    if (!access) return fail("No tienes acceso a este paciente", 403);
    const where = { patientId: access.patientId, companyId: access.companyId };
    const [budgets, payments, company] = await Promise.all([
        prisma.budget.findMany({ where, orderBy: { createdAt: "desc" } }),
        prisma.payment.findMany({ where, orderBy: { createdAt: "desc" } }),
        prisma.company.findUnique({ where: { id: access.companyId }, select: { priceList: true } })
    ]);
    const accepted = budgets.filter((b) => b.status === "ACCEPTED").reduce((s, b) => s + b.total, 0);
    const paid = payments.filter((p) => !p.voidedAt).reduce((s, p) => s + p.amount, 0);
    return NextResponse.json({ budgets, payments, accepted, paid, balance: accepted - paid, priceList: access.staff ? company?.priceList ?? {} : undefined });
}

export async function POST(req: NextRequest, { params }: Params) {
    const access = await patientAccess((await params).patientId);
    if (!access?.staff) return fail("No tienes acceso a este paciente", 403);
    const body = await req.json().catch(() => null);
    const raw: unknown[] = Array.isArray(body?.items) ? body.items : [];
    if (!raw.length || raw.length > 60) return fail("Agrega entre 1 y 60 conceptos.");
    const items = raw.map((r) => {
        const x = r as Record<string, unknown>;
        return { name: clean(x.name, 120), tooth: x.tooth == null ? null : Number(x.tooth), price: Number(x.price) };
    });
    if (items.some((i) => !i.name || !Number.isInteger(i.price) || i.price < 0 || i.price > 100_000_000 || (i.tooth !== null && !isTooth(i.tooth)))) {
        return fail("Revisa los conceptos: cada uno necesita nombre y precio en pesos.");
    }
    const budget = await prisma.budget.create({
        data: {
            companyId: access.companyId, patientId: access.patientId, authorName: access.userName,
            items, total: items.reduce((s, i) => s + i.price, 0), notes: clean(body.notes, 500) || null
        }
    });
    await tellPatient(access, "Tienes un presupuesto por revisar. Ábrelo en Mi Salud.");
    return NextResponse.json(budget);
}
