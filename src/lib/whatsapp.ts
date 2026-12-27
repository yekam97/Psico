// Recordatorios por WhatsApp Cloud API (Meta). Necesita en Vercel:
//   WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID y WHATSAPP_TEMPLATE (plantilla
//   aprobada con tres variables: paciente, profesional y fecha).
// WHATSAPP_TEMPLATE_LANG es opcional ("es" por defecto). Sin ellas no envía nada.

/** Número en formato internacional sin "+"; null si no sirve. */
export function internationalPhone(raw: string | null | undefined): string | null {
    let phone = (raw || "").replace(/\D/g, "").replace(/^00/, "");
    if (/^3\d{9}$/.test(phone)) phone = `57${phone}`; // celular colombiano sin indicativo
    return phone.length >= 11 && phone.length <= 15 ? phone : null;
}
export const whatsappEnabled = () => !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_TEMPLATE);

export async function sendReminder(to: string, values: [string, string, string]): Promise<void> {
    const res = await fetch(`https://graph.facebook.com/v25.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({
            messaging_product: "whatsapp", recipient_type: "individual", to, type: "template",
            template: {
                name: process.env.WHATSAPP_TEMPLATE, language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "es" },
                components: [{ type: "body", parameters: values.map((text) => ({ type: "text", text })) }]
            }
        }),
        signal: AbortSignal.timeout(10_000)
    });
    if (!res.ok) throw new Error(`WhatsApp respondió ${res.status}: ${(await res.text()).slice(0, 300)}`);
}
