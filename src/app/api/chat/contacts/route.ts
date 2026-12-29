import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";

/** A un paciente sin cuenta se le escribe por medio de su acudiente. */
async function throughGuardians(people: any[]) {
    const kids = people.filter((p) => p.guardianId);
    if (!kids.length) return people;
    const guardians = await prisma.user.findMany({ where: { id: { in: kids.map((k) => k.guardianId) } }, select: { id: true, name: true, email: true, role: true } });
    const list = people.filter((p) => !p.guardianId);
    for (const g of guardians) {
        const of = kids.filter((k) => k.guardianId === g.id).map((k) => k.name).join(", ");
        const at = list.findIndex((p) => p.id === g.id), entry = { ...g, name: `${g.name} (acudiente de ${of})` };
        if (at >= 0) list[at] = entry; else list.push(entry);
    }
    return list;
}

export async function GET() {
    const session = await getServerSession(authOptions);

    if (!session) {
        return NextResponse.json({ error: "Tu sesión no tiene permiso para esto. Entra de nuevo." }, { status: 401 });
    }

    const { role, companyId, profileId, id: userId } = session.user as any;

    try {
        let contacts: any[] = [];

        // Fetch unread counts for all potential senders to this user
        const unreadCounts = await (prisma as any).message.groupBy({
            by: ['senderId'],
            where: {
                receiverId: userId,
                companyId,
                isRead: false
            },
            _count: { id: true }
        });

        const unreadMap = unreadCounts.reduce((acc: any, curr: any) => {
            acc[curr.senderId] = curr._count.id;
            return acc;
        }, {});

        if (role === "ADMIN") {
            // Admins see everyone in the company
            const users = await prisma.user.findMany({
                where: {
                    companyId,
                    id: { not: userId }
                },
                select: { id: true, name: true, email: true, role: true, guardianId: true }
            });
            contacts = await throughGuardians(users);
        } else if (role === "PSYCHOLOGIST") {
            // Psychologists see their patients and all admins
            const admins = await prisma.user.findMany({
                where: { companyId, role: "ADMIN" },
                select: { id: true, name: true, email: true, role: true }
            });

            const assignments = await (prisma as any).patientPsychologist.findMany({
                where: { psychologistId: profileId },
                include: {
                    patient: {
                        include: {
                            user: { select: { id: true, name: true, email: true, role: true, guardianId: true } }
                        }
                    }
                }
            });

            contacts = [...admins, ...await throughGuardians(assignments.map((a: any) => a.patient.user))];
        } else if (role === "PATIENT") {
            // Patients see their psychologists and all admins
            const admins = await prisma.user.findMany({
                where: { companyId, role: "ADMIN" },
                select: { id: true, name: true, email: true, role: true }
            });

            const assignments = await (prisma as any).patientPsychologist.findMany({
                where: { patientId: profileId },
                include: {
                    psychologist: {
                        include: {
                            user: { select: { id: true, name: true, email: true, role: true } }
                        }
                    }
                }
            });

            const psychologists = assignments.map((a: any) => a.psychologist.user);
            contacts = [...admins, ...psychologists];
        }

        const contactsWithUnread = contacts.map(c => ({
            ...c,
            unreadCount: unreadMap[c.id] || 0
        }));

        return NextResponse.json(contactsWithUnread);
    } catch (error) {
        console.error("Error fetching chat contacts:", error);
        return NextResponse.json({ error: "No se pudo cargar la información. Inténtalo de nuevo." }, { status: 500 });
    }
}
