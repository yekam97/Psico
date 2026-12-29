import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import prisma from "./prisma";
import type { JWT } from "next-auth/jwt";
import { compare } from "bcryptjs"; // Need to install bcryptjs

// La sesión vive en el navegador hasta 30 días, así que en cada consulta se
// confirma en la base que la cuenta existe y conserva el acceso. Sin esto, a
// quien se le quita el acceso podría seguir viendo pacientes. Los valores "-"
// no coinciden con ningún registro: ninguna ruta devuelve datos con ellos.
async function refresh(token: JWT): Promise<JWT> {
    let account;
    try {
        account = await prisma.user.findUnique({ where: { id: String(token.id ?? "") }, select: { role: true, companyId: true, portalAccess: true, profile: { select: { id: true } } } });
    } catch (e) {
        console.error("Auth refresh error:", e); // base caída: las consultas de datos también fallarán
        return token;
    }
    if (!account?.portalAccess) return { ...token, revoked: true, role: "REVOKED", companyId: "-", profileId: "-", actingProfileId: null, actingName: null };
    const next: JWT = { ...token, revoked: false, role: account.role, companyId: account.companyId, profileId: account.profile?.id, actingName: null };
    if (token.actingProfileId && account.role === "PATIENT") {
        const child = await prisma.profile.findFirst({ where: { id: String(token.actingProfileId), user: { guardianId: String(token.id), companyId: account.companyId, role: "PATIENT" } }, select: { id: true, user: { select: { name: true } } } });
        if (child) { next.profileId = child.id; next.actingName = child.user.name; } else next.actingProfileId = null;
    }
    return next;
}

export const authOptions: NextAuthOptions = {
    secret: process.env.NEXTAUTH_SECRET,
    session: {
        strategy: "jwt",
    },
    providers: [
        CredentialsProvider({
            name: "Sign in",
            credentials: {
                email: { label: "Email", type: "email" },
                password: { label: "Password", type: "password" },
            },
            async authorize(credentials) {
                if (!credentials?.email || !credentials?.password) {
                    return null;
                }

                try {
                    // El registro guarda el correo en minúsculas; las cuentas
                    // anteriores pueden tener mayúsculas, así que van primero.
                    const byEmail = (email: string) => prisma.user.findUnique({ where: { email }, include: { profile: true } });
                    const user = await byEmail(credentials.email)
                        ?? await byEmail(credentials.email.trim().toLowerCase())
                        ?? await prisma.user.findFirst({ where: { email: { equals: credentials.email.trim(), mode: "insensitive" } }, include: { profile: true }, orderBy: { createdAt: "asc" } });

                    if (user && await compare(credentials.password, user.password)) {
                        if (!(user as any).portalAccess) {
                            // Distinguish this from a generic bad-credentials error so
                            // the login page can explain *why* (plan doesn't include
                            // portal access for this account) instead of implying a
                            // typo'd password.
                            throw new Error("NO_PORTAL_ACCESS");
                        }
                        return {
                            id: user.id,
                            email: user.email,
                            name: user.name,
                            role: user.role,
                            companyId: user.companyId,
                            profileId: user.profile?.id,
                            avatarUrl: (user as any).avatarUrl
                        };
                    }
                } catch (e) {
                    if (e instanceof Error && e.message === "NO_PORTAL_ACCESS") {
                        throw e;
                    }
                    console.error("Auth error:", e);
                }

                return null;
            },
        }),
    ],
    callbacks: {
        async jwt({ token, user, trigger, session }) {
            if (user) {
                token.role = (user as any).role;
                token.id = user.id;
                token.companyId = (user as any).companyId;
                token.profileId = (user as any).profileId;
                token.avatarUrl = (user as any).avatarUrl;
            }
            // Allow the client to push updates (e.g. after saving the profile
            // page) via useSession().update({ name, avatarUrl }) without a
            // full re-login.
            if (trigger === "update" && session) {
                if (typeof session.name === "string") token.name = session.name;
                if (typeof session.avatarUrl === "string") token.avatarUrl = session.avatarUrl;
            }
            // Un acudiente elige a cuál de sus pacientes está viendo. Aquí solo
            // se guarda la elección; abajo se comprueba en cada consulta.
            if (trigger === "update" && session && "actingProfileId" in session) token.actingProfileId = typeof session.actingProfileId === "string" ? session.actingProfileId : null;
            return user ? token : refresh(token);
        },
        async session({ session, token }) {
            if (session.user) {
                (session.user as any).role = token.role;
                (session.user as any).id = token.id;
                (session.user as any).companyId = token.companyId;
                (session.user as any).profileId = token.profileId;
                (session.user as any).avatarUrl = token.avatarUrl;
                (session.user as any).actingName = token.actingName ?? null;
                (session.user as any).revoked = !!token.revoked;
                if (token.name) session.user.name = token.name as string;
            }
            return session;
        },
    },
    pages: {
        signIn: "/login",
    },
};
