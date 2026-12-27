import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import prisma from "@/lib/prisma";
import { PLAN_MODULES, SPECIALTIES } from "@/lib/specialty";

// Límites con los que nace el plan. Después se cambian en Super Admin > Planes.
const FREE_PLAN = { name: "Gratis", maxPatients: 20, maxProfessionals: 1, modules: Object.values(PLAN_MODULES) as string[] };
// Freno para registros automáticos: centros gratis nuevos por hora en toda la plataforma.
const MAX_PER_HOUR = 20;

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

// Registro público: crea un centro en plan Gratis y su primer administrador.
export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => null);
    const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
    const companyName = text(body?.companyName), adminName = text(body?.adminName), email = text(body?.email).toLowerCase();
    const specialty = text(body?.specialty), password = typeof body?.password === "string" ? body.password : "";

    // Campo invisible para personas; solo lo llenan los robots
    if (text(body?.website)) return NextResponse.json({ success: true });
    if (!companyName || !adminName || companyName.length > 80 || adminName.length > 80) return bad("Escribe el nombre del centro y el tuyo.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return bad("Revisa el correo.");
    if (!(SPECIALTIES as readonly string[]).includes(specialty)) return bad("Elige una especialidad.");
    if (password.length < 10 || Buffer.byteLength(password) > 72) return bad("La contraseña debe tener entre 10 y 72 caracteres.");
    if (body?.accepted !== true) return bad("Debes aceptar los términos y la política de datos.");

    try {
        const plan = await prisma.plan.upsert({ where: { name: FREE_PLAN.name }, update: {}, create: FREE_PLAN });
        const recent = await prisma.company.count({ where: { planId: plan.id, createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } } });
        if (recent >= MAX_PER_HOUR) return bad("Hay muchos registros en este momento. Inténtalo más tarde.", 429);
        const taken = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true } });
        if (taken) return bad("Ya existe una cuenta con ese correo. Inicia sesión.", 409);

        const slug = companyName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "centro";
        const hashed = await bcrypt.hash(password, 10);
        await prisma.$transaction(async (tx) => {
            const company = await tx.company.create({
                data: { name: companyName, domain: `${slug}-${crypto.randomBytes(3).toString("hex")}`, specialty: specialty as any, planId: plan.id }
            });
            await tx.user.create({
                data: { email, password: hashed, name: adminName, role: Role.ADMIN, companyId: company.id, profile: { create: { hasConsented: true } } }
            });
        });
        return NextResponse.json({ success: true });
    } catch (error: any) {
        if (error?.code === "P2002") return bad("Ya existe una cuenta con ese correo. Inicia sesión.", 409);
        console.error("Error registering center:", error);
        return bad("No se pudo crear el centro. Inténtalo de nuevo.", 500);
    }
}
