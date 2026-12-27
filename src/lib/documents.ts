// Tipos de documento según la guía de MinSalud (ColombianPersonIdentifier).
export const DOCUMENT_TYPES: Record<string, string> = {
    CC: "Cédula de ciudadanía", TI: "Tarjeta de identidad", RC: "Registro civil", CE: "Cédula de extranjería",
    PA: "Pasaporte", PPT: "Permiso por protección temporal", PE: "Permiso especial de permanencia", CN: "Certificado de nacido vivo",
};

export interface Medicine { name: string; dose: string; route: string; frequency: string; duration: string; quantity: string }
export interface DocumentContent {
    diagnosis?: string; // texto libre
    code?: string; // CIE-10
    medicines?: Medicine[];
    text?: string; // cuerpo del certificado o indicaciones
    reason?: string; // motivo de consulta (RDA)
}
export type DocumentKind = "PRESCRIPTION" | "CERTIFICATE" | "RDA";
export const DOCUMENT_LABELS: Record<DocumentKind, string> = { PRESCRIPTION: "Fórmula médica", CERTIFICATE: "Certificado", RDA: "Resumen de atención (borrador RDA)" };

export const ageOn = (birthDate: string, on: Date) => {
    const [y, m, d] = birthDate.split("-").map(Number);
    const today = new Date(on.toLocaleDateString("en-CA", { timeZone: "America/Bogota" }));
    return today.getUTCFullYear() - y - (today.getUTCMonth() + 1 < m || (today.getUTCMonth() + 1 === m && today.getUTCDate() < d) ? 1 : 0);
};
export const pesos = (n: number) => `$${Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
