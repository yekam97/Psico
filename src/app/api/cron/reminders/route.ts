import { NextRequest, NextResponse } from "next/server";
import { formatInTimeZone } from "date-fns-tz";
import { es } from "date-fns/locale";
import prisma from "@/lib/prisma";
import { inboxOf } from "@/lib/people";
import { CLINIC_TIMEZONE, clinicDayBounds } from "@/lib/timezone";
import { professionalLabel } from "@/lib/specialty";
import { internationalPhone, sendReminder, whatsappEnabled } from "@/lib/whatsapp";
import { encryptionEnabled, encryptText } from "@/lib/clinical-crypto";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Recordatorio automático de las citas de mañana. Vercel lo llama una vez al
// día, entre las 9 y las 10 de la mañana en Colombia (ver vercel.json).
// Repetirlo no duplica mensajes: antes de enviar busca el mismo texto. Si
// existe la variable CRON_SECRET, solo Vercel puede llamarlo.
export async function GET(req: NextRequest) {
    const secret = process.env.CRON_SECRET;
    if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
        return NextResponse.json({ error: "Tu sesión no tiene permiso para esto. Entra de nuevo." }, { status: 401 });
    }

    const tomorrow = formatInTimeZone(new Date(Date.now() + 24 * 60 * 60 * 1000), CLINIC_TIMEZONE, "yyyy-MM-dd");
    const { start, end } = clinicDayBounds(tomorrow);

    try {
        const appointments = await (prisma as any).appointment.findMany({
            where: { status: "SCHEDULED", startTime: { gte: start, lte: end } },
            include: {
                company: { select: { specialty: true } },
                patient: { select: { phone: true, whatsappOptIn: true, user: { select: { id: true, name: true, portalAccess: true, guardianId: true } } } },
                psychologist: { select: { user: { select: { name: true } } } }
            }
        });

        const senders: Record<string, string | null> = {};
        let failed = 0;
        for (const a of appointments) {
            try {
                const phone = internationalPhone(a.patient.phone);
                if (whatsappEnabled() && a.patient.whatsappOptIn && phone && !a.whatsappSentAt) {
                    // Se marca antes de enviar: es preferible un aviso perdido a uno repetido
                    const claimed = await prisma.appointment.updateMany({ where: { id: a.id, whatsappSentAt: null }, data: { whatsappSentAt: new Date() } });
                    if (claimed.count) {
                        const day = formatInTimeZone(a.startTime, CLINIC_TIMEZONE, "EEEE d 'de' MMMM, h:mm a", { locale: es });
                        await sendReminder(phone, [a.patient.user.name || "paciente", a.psychologist.user.name || "tu profesional", day]).catch((error) => {
                            failed++;
                            console.error("Error sending WhatsApp for appointment", a.id, error);
                        });
                    }
                }
                // Sin acceso al portal no hay dónde leer el mensaje
                if (!a.patient.user.portalAccess && !a.patient.user.guardianId) continue;
                if (!(a.companyId in senders)) {
                    const admin = await prisma.user.findFirst({ where: { companyId: a.companyId, role: "ADMIN" }, orderBy: { createdAt: "asc" }, select: { id: true } });
                    senders[a.companyId] = admin?.id ?? null;
                }
                const senderId = senders[a.companyId];
                if (!senderId) continue;

                const when = formatInTimeZone(a.startTime, CLINIC_TIMEZONE, "EEEE d 'de' MMMM, h:mm a", { locale: es });
                const content = [
                    a.patient.user.guardianId ? `Recordatorio: ${a.patient.user.name} tiene una cita mañana.` : "Recordatorio: tienes una cita mañana.",
                    "",
                    `📅 ${when}`,
                    `👤 ${professionalLabel(a.company.specialty)}: ${a.psychologist.user.name}`,
                    `📍 ${a.type === "VIRTUAL" ? "Virtual" : "Presencial"}`,
                    ...(a.type === "VIRTUAL" && a.meetingLink ? ["", `🔗 ${a.meetingLink}`] : [])
                ].join("\n");
                const message = { companyId: a.companyId, senderId, receiverId: inboxOf(a.patient.user), content };
                const sent = await (prisma as any).message.findFirst({ where: message, select: { id: true } });
                if (!sent) await (prisma as any).message.create({ data: message });
            } catch (error) {
                failed++;
                console.error("Error sending reminder for appointment", a.id, error);
            }
        }
        failed += await encryptOldRecords();
        return NextResponse.json({ ok: failed === 0 }, { status: failed ? 500 : 200 });
    } catch (error) {
        console.error("Error sending reminders:", error);
        return NextResponse.json({ ok: false }, { status: 500 });
    }
}

// Al activar CLINICAL_KEY, lo que ya estaba guardado se va cifrando por tandas
// cada noche. La condición sobre el texto evita pisar un cambio simultáneo.
async function encryptOldRecords(): Promise<number> {
    if (!encryptionEnabled()) return 0;
    try {
        const take = 300, where = { NOT: { content: { startsWith: "enc1:" } } };
        for (const n of await prisma.clinicalNote.findMany({ where, take, select: { id: true, content: true } }))
            await prisma.clinicalNote.updateMany({ where: { id: n.id, content: n.content }, data: { content: encryptText(n.content) } });
        for (const t of await prisma.toothRecord.findMany({ where: { NOT: { procedure: { startsWith: "enc1:" } } }, take, select: { id: true, procedure: true } }))
            await prisma.toothRecord.updateMany({ where: { id: t.id, procedure: t.procedure }, data: { procedure: encryptText(t.procedure) } });
        for (const o of await prisma.optometryRecord.findMany({ where: { notes: { not: null }, NOT: { notes: { startsWith: "enc1:" } } }, take, select: { id: true, notes: true } }))
            await prisma.optometryRecord.updateMany({ where: { id: o.id, notes: o.notes }, data: { notes: encryptText(o.notes!) } });
        return 0;
    } catch (error) {
        console.error("Error encrypting old records:", error);
        return 1;
    }
}
