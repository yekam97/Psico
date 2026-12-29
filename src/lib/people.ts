// Pacientes sin correo propio: los maneja otra cuenta (su "acudiente").
const NO_EMAIL = "@paciente.invalid";
export const placeholderEmail = (id: string) => `${id}${NO_EMAIL}`;
/** El correo si es real; null si el paciente no tiene uno. */
export const realEmail = (email?: string | null) => (email && !email.endsWith(NO_EMAIL) ? email : null);
/** Quién lee los mensajes de esta persona. */
export const inboxOf = (user: { id: string; guardianId?: string | null }) => user.guardianId || user.id;
export const normalizeEmail = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "");
/** Sin tildes ni mayúsculas, para buscar. */
export const plainText = (s?: string | null) => (s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** true si cada palabra buscada está en alguno de los campos. Los teléfonos y cédulas se comparan sin espacios. */
export function matches(search: string, ...fields: (string | null | undefined)[]) {
    const text = plainText(fields.filter(Boolean).join(" ")), digits = fields.map((f) => (f ?? "").replace(/\D/g, "")).join(" ");
    const query = plainText(search).trim(), number = query.replace(/[\s.+-]/g, "");
    return (/^\d{3,}$/.test(number) && digits.includes(number)) || query.split(/\s+/).every((w) => text.includes(w));
}
/** Alergias registradas de verdad; null solo si dice claramente que no hay. */
export const knownAllergies = (v?: string | null) => (v?.trim() && !/^(ningun[ao]?s?( conocidas?)?|niega( alergias)?|no|no tiene|no refiere|sin alergias( conocidas)?|n\/?a|-+)\.?$/.test(plainText(v.trim())) ? v.trim() : null);
