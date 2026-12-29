import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { CENTER_ROLES, emailTaken, findGuardian, profilesInCenter, withoutPassword } from "@/lib/center-scope";
import { normalizeEmail, placeholderEmail, realEmail } from "@/lib/people";
import { Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { hasModule, PLAN_MODULES } from "@/lib/specialty";

export async function GET() {
    const session = await getServerSession(authOptions);

    if (!session || (session.user as any).role !== "ADMIN") {
        return NextResponse.json({ error: "Tu sesión no tiene permiso para esto. Entra de nuevo." }, { status: 401 });
    }

    const companyId = (session.user as any).companyId;

    try {
        const users = await prisma.user.findMany({
            where: { companyId, role: { not: "SUPER_ADMIN" } },
            include: {
                profile: {
                    include: {
                        assignedPsychologists: {
                            include: {
                                psychologist: {
                                    include: {
                                        user: {
                                            select: { name: true }
                                        }
                                    }
                                }
                            }
                        },
                        therapyInventory: true
                    }
                }
            } as any,
            orderBy: { createdAt: 'desc' }
        });

        const names = new Map(users.map((u) => [u.id, u.name]));
        const open = new Set((await prisma.availability.findMany({ where: { companyId, isActive: true }, select: { psychologistId: true } })).map((a) => a.psychologistId));
        return NextResponse.json(users.map((u: any) => {
            const { signature: _signature, ...profile } = u.profile ?? {};
            return withoutPassword({
                ...u, profile: u.profile ? profile : null, email: realEmail(u.email) ?? "",
                guardianName: u.guardianId ? names.get(u.guardianId) ?? null : null,
                hasSchedule: u.role === "PSYCHOLOGIST" ? open.has(u.profile?.id) : undefined
            });
        }));
    } catch (error) {
        console.error("Error fetching users:", error);
        return NextResponse.json({ error: "No se pudo cargar la información. Inténtalo de nuevo." }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    const session = await getServerSession(authOptions);

    if (!session || (session.user as any).role !== "ADMIN") {
        return NextResponse.json({ error: "Tu sesión no tiene permiso para esto. Entra de nuevo." }, { status: 401 });
    }

    const companyId = (session.user as any).companyId;
    const { email: rawEmail, password, name, role, psychologistIds, phone, guardianId } = await req.json();
    // Un paciente a cargo de otro (un hijo) no necesita correo: lo maneja la cuenta de su acudiente
    const guardian = role === "PATIENT" && guardianId ? await findGuardian(guardianId, companyId) : null;
    if (role === "PATIENT" && guardianId && !guardian) return NextResponse.json({ error: "Elige un acudiente de tu centro que tenga cuenta propia." }, { status: 400 });
    const email = guardian ? placeholderEmail(crypto.randomUUID()) : normalizeEmail(rawEmail);
    if (!name?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Revisa el nombre y el correo." }, { status: 400 });
    if (await emailTaken(email)) return NextResponse.json({ error: "Ya existe una persona con ese correo. Usa otro o búscala en la lista." }, { status: 409 });
    if (!CENTER_ROLES.includes(role)) {
        return NextResponse.json({ error: "Rol no válido" }, { status: 400 });
    }
    if (role === "PATIENT" && psychologistIds?.length && !(await profilesInCenter(psychologistIds.slice(0, 2), companyId, "PSYCHOLOGIST"))) {
        return NextResponse.json({ error: "Ese profesional no pertenece a tu centro" }, { status: 400 });
    }

    try {
        let portalAccess = true;

        if (role === "PATIENT" || role === "PSYCHOLOGIST") {
            const company = await prisma.company.findUnique({
                where: { id: companyId },
                select: { plan: { select: { maxPatients: true, maxProfessionals: true, modules: true } } }
            });

            const limit = role === "PATIENT" ? company?.plan?.maxPatients : company?.plan?.maxProfessionals;
            if (typeof limit === "number") {
                const currentCount = await prisma.user.count({ where: { companyId, role: role as Role } });
                if (currentCount >= limit) {
                    const noun = role === "PATIENT" ? "pacientes" : "profesionales";
                    return NextResponse.json({
                        error: `Tu plan permite un máximo de ${limit} ${noun}. Actualiza tu plan para agregar más.`
                    }, { status: 400 });
                }
            }

            // Plans without PORTAL_ACCESS create the record (for note-taking/
            // organization) but it can never log in — see User.portalAccess
            // and src/lib/auth-options.ts. The password is meaningless in
            // that case, so a random one replaces whatever was submitted
            // instead of requiring the admin to invent one for an account
            // that will never use it.
            portalAccess = !guardian && hasModule(company?.plan?.modules ?? null, PLAN_MODULES.PORTAL_ACCESS);
        }

        const effectivePassword = portalAccess ? password : crypto.randomBytes(24).toString("hex");
        if (portalAccess && !password) {
            return NextResponse.json({ error: "La contraseña es requerida" }, { status: 400 });
        }

        const hashedPassword = await bcrypt.hash(effectivePassword, 10);

        // Create User and Profile in a transaction
        const newUser = await prisma.$transaction(async (tx) => {
            const user = await tx.user.create({
                data: {
                    email,
                    password: hashedPassword,
                    name,
                    role: role as Role,
                    portalAccess,
                    guardianId: guardian?.id,
                    companyId,
                    profile: {
                        create: {
                            phone,
                            // Initialize therapy inventory if patient
                            ...(role === "PATIENT" ? {
                                therapyInventory: {
                                    create: {
                                        totalAssigned: 0,
                                        remaining: 0
                                    }
                                }
                            } : {})
                        }
                    }
                },
                include: { profile: true }
            });

            // Handle Psychologist assignments if role is PATIENT
            if (role === "PATIENT" && psychologistIds && psychologistIds.length > 0) {
                const assignments = psychologistIds.slice(0, 2).map((pid: string) => ({
                    patientId: user.profile!.id,
                    psychologistId: pid
                }));

                await (tx as any).patientPsychologist.createMany({
                    data: assignments
                });
            }

            // El profesional nuevo empieza con el horario del centro, si ya se configuró
            if (role === "PSYCHOLOGIST") {
                const company = await tx.company.findUnique({ where: { id: companyId }, select: { businessHours: true } });
                const days = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"], hours = (company?.businessHours ?? {}) as Record<string, { open?: string; close?: string; closed?: boolean }>;
                const data = days.flatMap((k, dayOfWeek) => {
                    const h = hours[k];
                    return h && !h.closed && h.open && h.close && h.open < h.close ? [{ companyId, psychologistId: user.profile!.id, dayOfWeek, startTime: h.open, endTime: h.close }] : [];
                });
                if (data.length) await tx.availability.createMany({ data });
                return { ...user, needsSchedule: !data.length };
            }

            return user;
        }, { timeout: 15000 });

        return NextResponse.json(withoutPassword(newUser));
    } catch (error: any) {
        console.error("Error creating user:", error);
        if (error.code === 'P2002') {
            return NextResponse.json({ error: "Ya existe una persona con ese correo. Usa otro o búscala en la lista." }, { status: 409 });
        }
        return NextResponse.json({ error: "No se pudo crear la persona. Inténtalo de nuevo." }, { status: 500 });
    }
}
