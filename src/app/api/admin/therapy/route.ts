import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { profilesInCenter } from "@/lib/center-scope";

export async function GET(req: NextRequest) {
    const session = await getServerSession(authOptions);

    if (!session || (session.user as any).role !== "ADMIN") {
        return NextResponse.json({ error: "Tu sesión no tiene permiso para esto. Entra de nuevo." }, { status: 401 });
    }

    const companyId = (session.user as any).companyId;

    try {
        const therapyBalances = await prisma.therapyInventory.findMany({
            where: { patient: { user: { companyId } } },
            include: {
                patient: { include: { user: { select: { name: true, email: true } } } }
            }
        });

        return NextResponse.json(therapyBalances);
    } catch (error) {
        console.error("Error fetching therapy balances:", error);
        return NextResponse.json({ error: "No se pudo cargar la información. Inténtalo de nuevo." }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    const session = await getServerSession(authOptions);

    if (!session || (session.user as any).role !== "ADMIN") {
        return NextResponse.json({ error: "Tu sesión no tiene permiso para esto. Entra de nuevo." }, { status: 401 });
    }

    const { patientId, amount, notes } = await req.json();

    try {
        if (!patientId || !Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 1000 || !(await profilesInCenter([patientId], (session.user as any).companyId, "PATIENT"))) {
            return NextResponse.json({ error: "Paciente o cantidad no válidos" }, { status: 400 });
        }

        const result = await prisma.$transaction(async (tx) => {
            if (amount < 0) {
                // Corregir una recarga de más: nunca por debajo de cero
                const done = await tx.therapyInventory.updateMany({ where: { patientId, remaining: { gte: -amount } }, data: { remaining: { increment: amount }, totalAssigned: { increment: amount } } });
                if (!done.count) return null;
                const inventory = await tx.therapyInventory.findUniqueOrThrow({ where: { patientId } });
                await tx.therapyTransaction.create({ data: { inventoryId: inventory.id, amount, type: "ADMIN_ADJUSTMENT", notes: notes || "Corrección del saldo" } });
                return inventory;
            }
            const inventory = await (tx as any).therapyInventory.upsert({
                where: { patientId },
                update: {
                    totalAssigned: { increment: amount },
                    remaining: { increment: amount }
                },
                create: {
                    patientId,
                    totalAssigned: amount,
                    remaining: amount
                }
            });

            await (tx as any).therapyTransaction.create({
                data: {
                    inventoryId: inventory.id,
                    amount,
                    type: "PURCHASE",
                    notes: notes || "Recarga administrativa"
                }
            });

            return inventory;
        });

        if (!result) return NextResponse.json({ error: "No puedes quitar más sesiones de las que tiene." }, { status: 400 });
        return NextResponse.json(result);
    } catch (error) {
        console.error("Error updating therapy balance:", error);
        return NextResponse.json({ error: "No se pudo cambiar el saldo. Inténtalo de nuevo." }, { status: 500 });
    }
}
