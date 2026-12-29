import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { clean, fail } from "@/lib/patient-access";
import { isDate } from "@/lib/scheduling";
import { clinicToday } from "@/lib/timezone";
import { plain } from "@/lib/voice/parser";
import { aiEnabled, askGemini } from "@/lib/ai/gemini";
import { maskPhrase } from "@/lib/ai/mask";
import { ORDER_SCHEMA, orderPrompt, toRead } from "@/lib/ai/agenda";

// Consultas por centro al día, para no agotar la cuota de todos.
const DAILY = Number(process.env.AI_DAILY_LIMIT) || 100;

/** Interpreta una orden de agenda que las reglas no entendieron. No cambia nada: la respuesta se confirma en pantalla. `null` = sin respuesta. */
export async function POST(req: NextRequest) {
    const user = (await getServerSession(authOptions))?.user as any;
    if (user?.role !== "ADMIN") return fail("No tienes permiso.", 401);
    const b = await req.json().catch(() => null), text = clean(b?.text, 300), shown = b?.shown;
    if (!text || !isDate(shown)) return fail("Falta la frase.");
    // Una negación mal leída haría lo contrario: esas quedan solo con las reglas
    if (!aiEnabled() || /\b(no|nunca|tampoco|todavia|aun)\b/.test(plain(text))) return NextResponse.json(null);

    try {
        const key = { companyId: user.companyId, date: clinicToday() };
        const used = await prisma.aiUsage.upsert({ where: { companyId_date: key }, create: { ...key, count: 1 }, update: { count: { increment: 1 } } });
        if (used.count > DAILY) return NextResponse.json(null);
        const people = await prisma.user.findMany({ where: { companyId: user.companyId }, select: { name: true } });
        const masked = maskPhrase(text, people.map((p) => p.name || ""));
        return NextResponse.json(toRead(await askGemini(orderPrompt(masked, key.date, shown), ORDER_SCHEMA), masked, shown));
    } catch (error) {
        console.error("Error understanding order:", error);
        return NextResponse.json(null);
    }
}
