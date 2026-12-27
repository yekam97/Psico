import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";
import { CENTER_ROLES, profilesInCenter, withoutPassword } from "@/lib/center-scope";
import { Role } from "@prisma/client";
import bcrypt from "bcryptjs";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(authOptions);
    const { id } = await params;

    if (!session || (session.user as any).role !== "ADMIN") {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const companyId = (session.user as any).companyId;
    const { email, password, name, role, psychologistIds, phone } = await req.json();
    if (!CENTER_ROLES.includes(role)) {
        return NextResponse.json({ error: "Rol no válido" }, { status: 400 });
    }
    if (role === "PATIENT" && psychologistIds?.length && !(await profilesInCenter(psychologistIds.slice(0, 2), companyId, "PSYCHOLOGIST"))) {
        return NextResponse.json({ error: "Ese profesional no pertenece a tu centro" }, { status: 400 });
    }

    try {
        const updatedUser = await prisma.$transaction(async (tx) => {
            // Find user first to confirm companyId and profile
            const existingUser = await (tx as any).user.findFirst({
                where: { id, companyId, role: { not: "SUPER_ADMIN" } },
                include: { profile: true }
            });

            if (!existingUser) throw new Error("User not found");

            let updateData: any = {
                email,
                name,
                role: role as Role,
                profile: {
                    update: {
                        phone,
                    }
                }
            };

            if (password) {
                updateData.password = await bcrypt.hash(password, 10);
            }

            // Update Basic User Info
            const user = await (tx as any).user.update({
                where: { id },
                data: updateData,
                include: { profile: true }
            });

            // Handle assignments if role is PATIENT
            if (role === "PATIENT") {
                // Remove all existing assignments first
                await (tx as any).patientPsychologist.deleteMany({
                    where: { patientId: user.profile!.id }
                });

                // Create new assignments (max 2)
                if (psychologistIds && psychologistIds.length > 0) {
                    const newAssignments = psychologistIds.slice(0, 2).map((pid: string) => ({
                        patientId: user.profile!.id,
                        psychologistId: pid
                    }));

                    await (tx as any).patientPsychologist.createMany({
                        data: newAssignments
                    });
                }
            } else {
                // If role changed from PATIENT, we should cleanup assignments where they are the patient
                await (tx as any).patientPsychologist.deleteMany({
                    where: { patientId: user.profile!.id }
                });
            }

            return user;
        });

        return NextResponse.json(withoutPassword(updatedUser));
    } catch (error: any) {
        console.error("Error updating user:", error);
        return NextResponse.json({ error: error.message || "Error updating user" }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(authOptions);
    const { id } = await params;

    if (!session || (session.user as any).role !== "ADMIN") {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const companyId = (session.user as any).companyId;

    try {
        // Confirm user belongs to company
        const user = await prisma.user.findFirst({
            where: { id, companyId, role: { not: "SUPER_ADMIN" } },
            include: { profile: true }
        });

        if (!user) {
            return NextResponse.json({ error: "User not found" }, { status: 404 });
        }

        if (user.role === "ADMIN") {
            const adminCount = await (prisma as any).user.count({
                where: { companyId, role: "ADMIN" }
            });

            if (adminCount <= 1) {
                return NextResponse.json({ error: "Cannot delete the last administrator" }, { status: 400 });
            }
        }

        // La historia clínica y los pagos se conservan: a esa persona se le
        // quita el acceso en vez de borrarla.
        if (user.profile) {
            const id = user.profile.id;
            const [notes, teeth, eyes, images, budgets, payments, consents, documents] = await Promise.all([
                prisma.clinicalNote.count({ where: { OR: [{ patientId: id }, { psychologistId: id }] } }),
                prisma.toothRecord.count({ where: { OR: [{ patientId: id }, { doctorId: id }] } }),
                prisma.optometryRecord.count({ where: { OR: [{ patientId: id }, { doctorId: id }] } }),
                prisma.clinicalImage.count({ where: { patientId: id } }),
                prisma.budget.count({ where: { patientId: id } }),
                prisma.payment.count({ where: { patientId: id } }),
                prisma.consentForm.count({ where: { patientId: id } }),
                prisma.clinicalDocument.count({ where: { OR: [{ patientId: id }, { professionalId: id }] } })
            ]);
            if (notes + teeth + eyes + images + budgets + payments + consents + documents > 0) {
                await prisma.user.update({ where: { id: user.id }, data: { portalAccess: false } });
                return NextResponse.json({ error: "Tiene historia clínica o pagos, que deben conservarse. No se borró, pero ya no puede ingresar." }, { status: 409 });
            }
        }

        // Delete user ( cascade delete via prisma transaction to ensure clean up if not using native DB cascade)
        await prisma.$transaction(async (tx) => {
            if (user.profile) {
                const profileId = user.profile.id;

                // Delete assignments
                await (tx as any).patientPsychologist.deleteMany({
                    where: { OR: [{ patientId: profileId }, { psychologistId: profileId }] }
                });

                // Delete therapy inventory
                if (user.role === "PATIENT") {
                    await (tx as any).therapyInventory.deleteMany({ where: { patientId: profileId } });
                }

                // Delete notes, appointments etc. or mark as deleted? For now, we clean up
                await (tx as any).appointment.deleteMany({
                    where: { OR: [{ patientId: profileId }, { psychologistId: profileId }] }
                });
                await (tx as any).clinicalNote.deleteMany({
                    where: { OR: [{ patientId: profileId }, { psychologistId: profileId }] }
                });
                await (tx as any).availability.deleteMany({ where: { psychologistId: profileId } });
                await (tx as any).waitlist.deleteMany({ where: { patientId: profileId } });

                // Finally delete profile
                await (tx as any).profile.delete({ where: { id: profileId } });
            }

            // Delete User
            await (tx as any).user.delete({ where: { id } });
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Error deleting user:", error);
        return NextResponse.json({ error: "Error deleting user" }, { status: 500 });
    }
}
