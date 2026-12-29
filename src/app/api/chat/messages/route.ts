import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";

export async function GET(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: "Tu sesión no tiene permiso para esto. Entra de nuevo." }, { status: 401 });

    const contactId = req.nextUrl.searchParams.get("contactId");
    if (!contactId) return NextResponse.json({ error: "Elige a quién escribirle." }, { status: 400 });

    const userId = (session.user as any).id;
    const companyId = (session.user as any).companyId;

    try {
        const messages = await (prisma as any).message.findMany({
            where: {
                companyId,
                OR: [
                    { senderId: userId, receiverId: contactId },
                    { senderId: contactId, receiverId: userId }
                ]
            },
            orderBy: { createdAt: "asc" }
        });

        return NextResponse.json(messages);
    } catch (error) {
        return NextResponse.json({ error: "No se pudo cargar la información. Inténtalo de nuevo." }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: "Tu sesión no tiene permiso para esto. Entra de nuevo." }, { status: 401 });

    const { receiverId, content } = await req.json();
    const userId = (session.user as any).id;
    const companyId = (session.user as any).companyId;

    try {
        const receiver = await prisma.user.findFirst({ where: { id: receiverId ?? "", companyId }, select: { id: true } });
        if (!receiver) return NextResponse.json({ error: "Contacto no encontrado" }, { status: 404 });

        const message = await (prisma as any).message.create({
            data: {
                content,
                senderId: userId,
                receiverId,
                companyId
            }
        });

        return NextResponse.json(message);
    } catch (error) {
        return NextResponse.json({ error: "No se pudo enviar el mensaje." }, { status: 500 });
    }
}

export async function PUT(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: "Tu sesión no tiene permiso para esto. Entra de nuevo." }, { status: 401 });

    const { senderId } = await req.json();
    const userId = (session.user as any).id;
    const companyId = (session.user as any).companyId;

    try {
        await (prisma as any).message.updateMany({
            where: {
                senderId,
                receiverId: userId,
                companyId,
                isRead: false
            },
            data: { isRead: true }
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        return NextResponse.json({ error: "No se pudo cargar la información. Inténtalo de nuevo." }, { status: 500 });
    }
}
