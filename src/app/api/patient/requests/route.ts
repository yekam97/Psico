import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { clean, fail } from "@/lib/patient-access";
import { notify } from "@/lib/scheduling";

const REQUESTS: Record<string, string> = {
    history: "Solicito una copia de mi historia clínica.",
    correct: "Solicito corregir mis datos personales.",
    delete: "Solicito eliminar mis datos personales o retirar mi autorización.",
    assign: "No tengo un profesional asignado. ¿Me pueden asignar uno para pedir mi cita?",
    recharge: "No tengo saldo para agendar. ¿Cómo hago la recarga?"
};

/** Pedidos del paciente al centro. Llegan al chat de todos los administradores, que son quienes responden. */
export async function POST(req: NextRequest) {
    const user = (await getServerSession(authOptions))?.user as any;
    if (user?.role !== "PATIENT") return fail("Entra con tu cuenta de paciente.", 401);
    const b = await req.json().catch(() => null);
    const text = Object.hasOwn(REQUESTS, b?.kind) ? REQUESTS[b.kind] : null;
    if (!text) return fail("Elige qué necesitas.");
    const admins = await prisma.user.findMany({ where: { companyId: user.companyId, role: "ADMIN" }, select: { id: true } });
    if (!admins.length) return fail("Tu centro no tiene a quién enviarle la solicitud. Llámalo directamente.", 409);
    const detail = clean(b.detail, 500);
    const content = `${user.actingName ? `(Paciente: ${user.actingName}) ` : ""}${text}${detail ? `\n${detail}` : ""}`;
    // El mismo pedido repetido en un día no se duplica
    const recent = await prisma.message.findFirst({ where: { senderId: user.id, content, createdAt: { gte: new Date(Date.now() - 864e5) } }, select: { id: true } });
    if (!recent) await notify(user.companyId, user.id, admins.map((a) => [a.id, content]));
    return NextResponse.json({ success: true });
}
