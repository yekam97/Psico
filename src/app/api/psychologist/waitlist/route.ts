import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";

export async function GET() {
    const session = await getServerSession(authOptions);

    if (!session || !["PSYCHOLOGIST", "ADMIN"].includes((session.user as any).role)) {
        return NextResponse.json({ error: "Tu sesión no tiene permiso para esto. Entra de nuevo." }, { status: 401 });
    }

    const companyId = (session.user as any).companyId;
    const profileId = (session.user as any).profileId;
    const role = (session.user as any).role;

    try {
        const waitlist = await (prisma as any).waitlist.findMany({
            where: {
                companyId,
                ...(role === "PSYCHOLOGIST" ? { psychologistId: profileId } : {})
            },
            include: {
                patient: {
                    include: {
                        user: { select: { id: true, name: true, guardianId: true } }
                    }
                }
            },
            orderBy: { createdAt: "asc" }
        });

        const formattedWaitlist = waitlist.map((w: any) => ({
            id: w.id,
            name: w.patient.user.name,
            userId: w.patient.user.guardianId || w.patient.user.id,
            patientId: w.patientId,
            addedDate: w.createdAt,
            preferredDate: w.preferredDate
        }));

        return NextResponse.json(formattedWaitlist);
    } catch (error) {
        console.error("Error fetching waitlist:", error);
        return NextResponse.json({ error: "No se pudo cargar la información. Inténtalo de nuevo." }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest) {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;

    if (!user || !["PSYCHOLOGIST", "ADMIN"].includes(user.role)) {
        return NextResponse.json({ error: "Tu sesión no tiene permiso para esto. Entra de nuevo." }, { status: 401 });
    }

    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
        return NextResponse.json({ error: "Falta la solicitud" }, { status: 400 });
    }

    try {
        await (prisma as any).waitlist.deleteMany({
            where: { id, companyId: user.companyId, ...(user.role === "PSYCHOLOGIST" ? { psychologistId: user.profileId } : {}) }
        });
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Error removing from waitlist:", error);
        return NextResponse.json({ error: "No se pudo quitar de la lista." }, { status: 500 });
    }
}
