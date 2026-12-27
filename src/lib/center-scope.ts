import prisma from "./prisma";

/** Roles que un centro puede crear. SUPER_ADMIN administra la plataforma y queda por fuera. */
export const CENTER_ROLES = ["ADMIN", "PSYCHOLOGIST", "PATIENT"];

/** true si todos los perfiles existen, son de ese centro y tienen ese rol. */
export async function profilesInCenter(ids: string[], companyId: string, role: "PATIENT" | "PSYCHOLOGIST"): Promise<boolean> {
    const unique = [...new Set(ids)];
    if (!unique.length) return true;
    const count = await prisma.profile.count({ where: { id: { in: unique }, user: { companyId, role } } });
    return count === unique.length;
}

/** Quita la contraseña cifrada antes de responder al navegador. */
export function withoutPassword<T extends object>(user: T): Omit<T, "password"> {
    const copy = { ...user } as Record<string, unknown>;
    delete copy.password;
    return copy as unknown as Omit<T, "password">;
}
