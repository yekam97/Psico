import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import { fail } from "@/lib/patient-access";
import { daySlots, isDate } from "@/lib/scheduling";

/** Horas libres de un día. Si está lleno, `next` es el próximo día con cupo. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ psychologistId: string }> }) {
    const user = (await getServerSession(authOptions))?.user as any;
    if (!(["ADMIN", "PSYCHOLOGIST"].includes(user?.role))) return fail("No tienes permiso.", 401);
    const date = req.nextUrl.searchParams.get("date");
    if (!isDate(date)) return fail("Elige una fecha.");
    try {
        return NextResponse.json(await daySlots(user.companyId, (await params).psychologistId, date));
    } catch (error) {
        console.error("Error fetching availability:", error);
        return fail("No se pudieron cargar los horarios.", 500);
    }
}
