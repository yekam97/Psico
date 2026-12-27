import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { fail, patientAccess } from "@/lib/patient-access";

// El paciente acepta o rechaza; el centro puede registrar esa decisión o anular.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const budget = await prisma.budget.findUnique({ where: { id: (await params).id } });
    const access = budget && await patientAccess(budget.patientId);
    if (!budget || !access || budget.companyId !== access.companyId) return fail("Presupuesto no encontrado", 404);
    const { status } = await req.json().catch(() => ({}));
    if (!["ACCEPTED", "REJECTED", "VOID"].includes(status) || (status === "VOID" && !access.staff)) return fail("Acción no válida");
    const from = status === "VOID" ? ["SENT", "ACCEPTED", "REJECTED"] : ["SENT"];
    const done = await prisma.budget.updateMany({
        where: { id: budget.id, status: { in: from } },
        data: { status, decidedAt: new Date(), decidedBy: access.userName }
    });
    return done.count ? NextResponse.json({ success: true }) : fail("Ese presupuesto ya tiene una decisión.", 409);
}
