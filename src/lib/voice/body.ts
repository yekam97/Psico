// Lo que el cuerpo 3D entiende y muestra en cada especialidad médica.
import { addDaysTo, CLINIC_TIMEZONE, clinicToday } from "@/lib/timezone";
import { type Finding, MARKS, nums, plain, regionsIn } from "./parser";

export type BodyType = "med" | "ped" | "gine" | "anes" | "cir";
const BODIES: Record<string, BodyType> = { PEDIATRICS: "ped", GYNECOLOGY_OBSTETRICS: "gine", ANESTHESIOLOGY: "anes", GENERAL_SURGERY: "cir" };
export const bodyOf = (specialty?: string | null): BodyType => BODIES[specialty ?? ""] ?? "med";

export const LIES = ["cefálica", "podálica", "transversa"];
export const ROMAN = ["I", "II", "III", "IV", "V", "VI"];
const LIE: [string, RegExp][] = [["cefálica", /\bcefalic/], ["podálica", /\b(podalic|de nalgas)/], ["transversa", /\btransvers/]];
const MARK: [string, RegExp][] = [["incisión", /\bincision/], ["trócar", /\btrocar/], ["drenaje", /\b(drenajes?|dren)\b/], ["hernia", /\bhernia/], ["masa", /\bmasas?\b/], ["cicatriz", /\bcicatri/]];
const VIEW: [string, RegExp][] = [["Espalda", /\b(espalda|atras)\b/], ["Lado", /\b(lado|perfil)\b/], ["Tronco", /\b(tronco|torax|cerca)\b/], ["Frente", /\b(frente|completa|cuerpo entero)\b/]];

export type BodyCommand = { k: "view"; v: string } | { k: "inside"; on: boolean };
/** Separa lo propio de la especialidad; `rest` sigue al intérprete general. */
export function parseBody(raw: string, type: BodyType): { out: Finding[]; err: string[]; rest: string; cmd?: BodyCommand } {
    const out: Finding[] = [], err: string[] = [], rest: string[] = [], all = nums(plain(raw));
    if (/\bpor fuera\b|\boculta(r)? los organos\b/.test(all)) return { out, err, rest: "", cmd: { k: "inside", on: false } };
    if (/\bpor dentro\b|^(muestra|muestrame|mostrar|ver)( los)? organos\b/.test(all)) return { out, err, rest: "", cmd: { k: "inside", on: true } };
    if (/^(vista|gira|girar|muestra|muestrame|mostrar|ver)\b/.test(all) && !/\b(dol|duel)/.test(all)) { const v = VIEW.find(([, r]) => r.test(all)); if (v) return { out, err, rest: "", cmd: { k: "view", v: v[0] } }; }

    for (const part of all.split(/,(?!\d)/)) {
        const s = part.trim(); let m: RegExpMatchArray | null;
        if (!s) continue;
        const no = /\b(sin|no|niega)\b/.test(s);
        if (type === "gine") {
            const before = out.length + err.length;
            if (/\b(embarazo (finalizado|terminado)|finalizo el embarazo|termino el embarazo|ya no esta embarazada)\b/.test(s)) { out.push({ k: "preg", v: null }); continue; }
            // Una duración suelta («dolor hace 12 semanas») no es un embarazo
            if (!/\bhace\b|\b(dol|duel)/.test(s) && (m = s.match(/\b(\d{1,2}) semanas?(?:(?: y| mas| con)? (\d) dias?)?/)) && (/\b(embaraz|gestaci|gestante)/.test(s) || /^(tiene |son |con |de |van )?\d+ semanas?( (y|mas|con) \d dias?)?$/.test(s))) {
                if (no) err.push("Oí una negación. No marqué las semanas.");
                else if (+m[1] < 4 || +m[1] > 42 || +(m[2] ?? 0) > 6) err.push("El embarazo va de 4 a 42 semanas, y los días de 0 a 6.");
                else out.push({ k: "preg", v: +m[1], n: +(m[2] ?? 0) });
            }
            const lie = LIE.find(([, r]) => r.test(s));
            if (lie) { if (no) err.push("Oí una negación. No marqué la posición."); else out.push({ k: "lie", v: lie[0] }); }
            if (out.length + err.length > before) continue;
        }
        if (type === "anes") {
            const before = out.length + err.length, grade = (x: string) => /^\d/.test(x) ? +x : ROMAN.indexOf(x.toUpperCase()) + 1;
            if ((m = s.match(/\bmallampati(?: clase| grado)?(?: de)? (\d+|i{1,3}|iv)\b/))) { const n = grade(m[1]); if (n > 0 && n < 5) out.push({ k: "anes", n: "Mallampati", v: ROMAN[n - 1] }); else err.push("Mallampati va de I a IV."); }
            else if (/\bmallampati\b/.test(s)) err.push("¿Mallampati cuánto? Va de I a IV.");
            if ((m = s.match(/\basa(?: clase| grado)?(?: de)? (\d+|i{1,3}|iv|vi?)( ?e)?\b/))) { const n = grade(m[1]); if (n > 0 && n < 7) out.push({ k: "anes", n: "ASA", v: ROMAN[n - 1] + (m[2] ? " E" : "") }); else err.push("ASA va de I a VI."); }
            else if (/\basa\b/.test(s)) err.push("¿ASA cuánto? Va de I a VI.");
            if ((m = s.match(/\b(?:ayuno|ayunas)\b\D*(\d{1,2})( horas?)?/))) { if (+m[1] <= 72) out.push({ k: "anes", n: "Ayuno", v: `${+m[1]} ${+m[1] === 1 ? "hora" : "horas"}` }); else err.push("Ese ayuno está fuera de rango. Repítelo en horas."); }
            if (out.length + err.length > before) continue;
        }
        if (type === "cir") {
            const kinds = MARK.filter(([, r]) => r.test(s)).map(([t]) => t), places = regionsIn(s);
            if (kinds.length > 1) { err.push("Oí dos marcas. Dilas una por una."); continue; }
            if (kinds.length) {
                const t = kinds[0], off = /\b(retir|quit|ya no|corregid|reparad|resuelt)/.test(s);
                if (!off && no) err.push(`Entendí que NO hay ${t}. No marqué nada.`);
                else if (!places.length) err.push(`¿${t[0].toUpperCase() + t.slice(1)} en qué zona? Marco abdomen e ingles, por ejemplo «fosa iliaca derecha». Lo demás, escríbelo en la nota.`);
                else for (const z of places) out.push({ k: "mark", x: t, z, ...(off && { off }) });
                continue;
            }
        }
        rest.push(s);
    }
    return { out, err, rest: out.length || err.length ? rest.join(" , ") : raw };
}

const dayOf = (at: string) => clinicToday(new Date(at));
/** "3 oct" si el dato no es de hoy; vacío si es de hoy o está por confirmar. */
export const ago = (f: Finding) => !f.at || dayOf(f.at) === clinicToday() ? "" : new Date(f.at).toLocaleDateString("es-CO", { day: "numeric", month: "short", ...(dayOf(f.at).slice(0, 4) !== clinicToday().slice(0, 4) && { year: "numeric" }), timeZone: CLINIC_TIMEZONE });

export interface Pregnancy { weeks: number; days: number; said: Finding; /** Calculado desde una nota anterior. */ moved: boolean; /** Ya pasó la semana 42: hay que preguntar. */ over: boolean; /** Día en que cumple 40 semanas. */ due: string }
function pregnancy(said?: Finding): Pregnancy | null {
    if (!said || said.v === null) return null;
    const today = clinicToday(), from = said.at ? dayOf(said.at) : today, passed = Math.max(0, Math.round((Date.parse(today) - Date.parse(from)) / 864e5)), total = Number(said.v) * 7 + Number(said.n || 0) + passed;
    return { weeks: Math.floor(total / 7), days: total % 7, said, moved: passed > 0, over: total > 42 * 7 + 6, due: addDaysTo(today, 280 - total) };
}

/** Lo vigente: el último dato de cada cosa, sin lo que ya se retiró ni el dolor en cero. */
export function bodyFacts(all: Finding[]) {
    const vitals: Record<string, Finding> = {}, anes: Record<string, Finding> = {}, pains = new Map<string, Finding>(), marks = new Map<string, Finding>();
    let allergy: Finding | undefined, preg: Finding | undefined, lie: Finding | undefined;
    for (const f of all) {
        if (f.k === "vital") vitals[String(f.n)] = f;
        else if (f.k === "anes") anes[String(f.n)] = f;
        else if (f.k === "allergy") allergy = f;
        else if (f.k === "preg") { if (f.v === null) lie = undefined; preg = f; }
        else if (f.k === "lie") lie = f;
        else if (f.k === "pain" || f.k === "mark") { const list = f.k === "pain" ? pains : marks, key = f.k === "pain" ? `${f.z}${f.d}` : `${f.x}${f.z}`; list.delete(key); if (!f.off && !(f.k === "pain" && f.v === 0)) list.set(key, f); }
    }
    return { vitals, anes, allergy, lie, preg: pregnancy(preg), ended: preg?.v === null, pains: [...pains.values()], marks: [...marks.values()] };
}
export type BodyFacts = ReturnType<typeof bodyFacts>;
export { MARKS };
