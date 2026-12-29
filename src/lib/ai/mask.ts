import { plain } from "@/lib/voice/parser";

// Solo salen de la app las palabras de esta lista y los números cortos. Todo lo
// demás (nombres, síntomas, motivos, apodos) se cambia por X1, X2… Es una lista
// de lo permitido, no de lo prohibido: una palabra desconocida nunca se envía.
const SAFE = new Set((
    "a al ante antes con contra de del desde durante e el ella en entre es esa ese eso esta estas este esto estos ha han hasta hay la las le les lo los me mi mas menos muy no nos o para pa pal pero por porfa porfavor que se si sin sobre su sus te todo toda todos u un una unas uno unos y ya yo " +
    "hoy manana pasado ayer dia dias semana semanas mes meses proximo proxima siguiente viene entrante hora horas minuto minutos media medio cuarto punto temprano tarde tardecita noche mediodia madrugada mananita am pm primera ultima primero ultimo ahora luego despues mismo misma otra otro " +
    "lunes martes miercoles jueves viernes sabado domingo enero febrero marzo abril mayo junio julio agosto septiembre setiembre octubre noviembre diciembre " +
    "cita citas citica turno turnos consulta consultas sesion sesiones control agenda espacio espacios cupo cupos campo hueco lugar horario paciente pacientes doctor doctora dr dra profesional medico medica senor senora don dona virtual presencial videollamada linea consultorio sala recepcion " +
    "agenda agendar agendame agende agendale programa programar programame reserva reservar reservame aparta apartar apartame apartale separa separar separame separale apunta apuntar apuntame anota anotar anotame anotale cuadra cuadrar cuadrame cuadrale mete meter meteme metele pon poner ponle ponme ponga coloca colocar colocale ubica ubicar acomoda acomodar acomodame asigna asignar dale dame darle haz hazle hacer busca buscar buscame necesito necesita necesitamos quiere quiero quieren pide pidio pidieron solicita solicito registra registrar crea crear da dar deja dejar dejala dejalo dejame " +
    "mueve mover mueveme muevela muevelo cambia cambiar cambiame cambiala cambialo pasa pasar pasame pasala pasalo corre correr correla correlo aplaza aplazar aplazala pospon posponer posponla reprograma reprogramar adelanta adelantar atrasa atrasar traslada trasladar " +
    "cancela cancelar cancelame cancelala cancelalo cancele cancelo anula anular quita quitar quitame quitala borra borrar elimina eliminar tumba tumbar saca sacar bota " +
    "llego llegaron llegado llega vino vinieron aparecio esta estan aqui aca espera esperando termino terminaron termina finalizo finaliza salio acabo acaba completada lista listo asistio asiste falto fallo inasistencia presento plantada planto " +
    "muestra muestrame mostrar ver veamos abre abrir ir vamos " +
    "cero dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve treinta cuarenta cincuenta puede poder podria favor gracias"
).split(/\s+/));
// Palabras de la lista que también son nombre de alguien del centro (Julio,
// Domingo, Campo): se tapan, salvo que por su posición sean claramente una fecha.
const KEEP = new Set("a de del la las los el y e san doctor doctora dr dra paciente profesional".split(" "));
const MONTH = /^(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)$/;
const DAY = /^(lunes|martes|miercoles|jueves|viernes|sabado|domingo)$/;
const isDatePart = (t: string, prev = "", prev2 = "") => MONTH.test(t) ? prev === "de" && /^(\d{1,2}|primero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|veinte|treinta|(dieci|veinti)[a-z]+)$/.test(prev2) : DAY.test(t) && /^(el|este|del|proximo)$/.test(prev);
const NUMBER = /^(\d+|cero|un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|(dieci|veinti)[a-z]+|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|[a-z]*cientos)$/;

/** `reason` se queda en el servidor. */
export interface Masked { text: string; reason: string; words: Record<string, string> }

/** `names`: nombres del centro, para tapar también a un "Julio" o un "Domingo". */
export function maskPhrase(raw: string, names: string[]): Masked {
    const known = new Set(names.flatMap((n) => plain(n).split(/[^a-z0-9]+/)));
    // El motivo no hace falta para entender la orden
    const [phrase, ...why] = raw.replace(/\b([ap])\.?\s*m\b\.?/gi, "$1m").split(/\b(?:porque|motivo|debido a|ya que)\b[\s,:]*/i);
    const tokens = plain(phrase.replace(/(\d):(\d\d)/g, "$1h$2")
        // Teléfonos y documentos, aunque vengan con puntos o espacios
        .replace(/\d(?:[\s.\-]*\d){4,}/g, " numerotapado "))
        .match(/\d{1,2}h\d\d|\d+|[a-z]+|[^\s\da-z,]+/g) ?? [];
    // …o dictados cifra por cifra
    const long = new Set<number>();
    for (let i = 0, from = 0; i <= tokens.length; i++) if (i === tokens.length || !NUMBER.test(tokens[i])) { if (i - from >= 5) for (let k = from; k < i; k++) long.add(k); from = i + 1; }
    const words: Record<string, string> = {}, seen = new Map<string, string>();
    const text = tokens.map((t, i) => {
        if (/^\d{1,2}h\d\d$/.test(t)) return t.replace("h", ":");
        if (!long.has(i)) {
            if (/^\d{1,2}$/.test(t)) return t;
            if (SAFE.has(t) && (!known.has(t) || KEEP.has(t) || isDatePart(t, tokens[i - 1], tokens[i - 2]))) return t;
        }
        if (!/[a-z\d]/.test(t)) return "";
        if (!seen.has(t)) { const k = `X${seen.size + 1}`; seen.set(t, k); words[k] = t; }
        return seen.get(t)!;
    }).filter(Boolean).join(" ").slice(0, 400);
    return { text, reason: why.join(" ").trim(), words };
}
