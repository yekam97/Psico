import crypto from "crypto";

// Cifrado de datos clínicos en la base (AES-256-GCM). Se activa al definir la
// variable CLINICAL_KEY (mínimo 32 caracteres). Sin ella todo se guarda como
// antes. Si la clave se pierde o cambia, lo cifrado NO se puede recuperar.
const PREFIX = "enc1:";
const MAGIC = Buffer.from("ENC1");
let cached: { secret: string; key: Buffer } | null = null;

function getKey(): Buffer | null {
    const secret = process.env.CLINICAL_KEY;
    if (!secret) return null;
    if (secret.length < 32) throw new Error("CLINICAL_KEY debe tener al menos 32 caracteres");
    if (cached?.secret !== secret) cached = { secret, key: crypto.scryptSync(secret, "healthsaas-clinical-v1", 32) };
    return cached.key;
}
export const encryptionEnabled = () => !!process.env.CLINICAL_KEY;
export const isEncrypted = (text: string) => text.startsWith(PREFIX);

function seal(data: Buffer, key: Buffer): Buffer {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const body = Buffer.concat([cipher.update(data), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]);
}
function open(sealed: Buffer, key: Buffer): Buffer {
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, sealed.subarray(0, 12));
    decipher.setAuthTag(sealed.subarray(12, 28));
    return Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]);
}

export function encryptText(text: string): string {
    const key = getKey();
    return key ? PREFIX + seal(Buffer.from(text, "utf8"), key).toString("base64") : text;
}
/** null si está cifrado y la clave falta o no corresponde. */
export function tryDecrypt(text: string): string | null {
    if (!isEncrypted(text)) return text;
    try {
        const key = getKey();
        return key && open(Buffer.from(text.slice(PREFIX.length), "base64"), key).toString("utf8");
    } catch (error) {
        console.error("No se pudo descifrar un dato clínico:", error);
        return null;
    }
}
export const decryptText = (text: string) => tryDecrypt(text) ?? "[Contenido cifrado: falta la clave o no corresponde]";

export function encryptBytes(data: Buffer): Buffer {
    const key = getKey();
    return key ? Buffer.concat([MAGIC, seal(data, key)]) : data;
}
export function decryptBytes(data: Buffer): Buffer | null {
    if (!data.subarray(0, 4).equals(MAGIC)) return data;
    try {
        const key = getKey();
        return key && open(data.subarray(4), key);
    } catch (error) {
        console.error("No se pudo descifrar una imagen clínica:", error);
        return null;
    }
}
