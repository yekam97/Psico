import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { formatInTimeZone } from "date-fns-tz";
import { es } from "date-fns/locale";
import { NextResponse } from "next/server";
import { CLINIC_TIMEZONE } from "./timezone";
import { ageOn, DOCUMENT_LABELS, type DocumentContent, type DocumentKind } from "./documents";

const A4: [number, number] = [595.28, 841.89], M = 56, INK = rgb(0.09, 0.13, 0.17), SOFT = rgb(0.32, 0.38, 0.43), RED = rgb(0.72, 0.13, 0.1);
const when = (d: Date) => formatInTimeZone(d, CLINIC_TIMEZONE, "d 'de' MMMM 'de' yyyy, h:mm a", { locale: es });
interface Center { name: string; taxId: string | null; habilitationCode: string | null; address: string | null; phone: string | null }

/** Página con salto automático; el texto se corta por palabras. */
class Sheet {
    page!: PDFPage; y = 0;
    private constructor(readonly doc: PDFDocument, readonly regular: PDFFont, readonly bold: PDFFont) { this.next(); }
    static async open(title: string) {
        const doc = await PDFDocument.create();
        doc.setTitle(title); doc.setLanguage("es-CO");
        return new Sheet(doc, await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold));
    }
    next() { this.page = this.doc.addPage(A4); this.y = A4[1] - M; }
    room(h: number) { if (this.y - h < M + 14) this.next(); }
    /** La fuente estándar no tiene emojis ni alfabetos no latinos: se muestran como "?". */
    private safe(font: PDFFont, s: string) {
        const known = new Set(font.getCharacterSet());
        return [...s.normalize("NFC").replace(/\t/g, " ").replace(/−/g, "-")].map((c) => known.has(c.codePointAt(0)!) ? c : "?").join("");
    }
    text(value: string, { size = 11, bold = false, color = INK, gap = 0, x = M }: { size?: number; bold?: boolean; color?: typeof INK; gap?: number; x?: number } = {}) {
        const font = bold ? this.bold : this.regular, max = A4[0] - M - x, lh = size * 1.42;
        for (const para of value.replace(/\r/g, "").split("\n")) {
            let line = "";
            const flush = () => { this.room(lh); this.y -= lh; this.page.drawText(line, { x, y: this.y + lh * 0.28, size, font, color }); line = ""; };
            for (let word of this.safe(font, para).split(" ")) {
                while (font.widthOfTextAtSize(word, size) > max) { // palabra más larga que la línea
                    if (line) flush();
                    let n = word.length; while (font.widthOfTextAtSize(word.slice(0, n), size) > max) n--;
                    line = word.slice(0, n); flush(); word = word.slice(n);
                }
                const trial = line ? `${line} ${word}` : word;
                if (font.widthOfTextAtSize(trial, size) > max) { flush(); line = word; } else line = trial;
            }
            flush();
        }
        this.y -= gap;
    }
    pair(label: string, value: string | null | undefined) { if (value) this.text(`${label}: ${value}`); }
    rule() { this.room(18); this.y -= 8; this.page.drawLine({ start: { x: M, y: this.y }, end: { x: A4[0] - M, y: this.y }, thickness: 0.7, color: SOFT }); this.y -= 8; }
    async signature(png: string | null, lines: string[]) {
        this.room(130); this.y -= 14;
        if (png) {
            const img = await this.doc.embedPng(png), s = Math.min(200 / img.width, 70 / img.height);
            this.y -= 74; this.page.drawImage(img, { x: M, y: this.y, width: img.width * s, height: img.height * s });
        } else this.y -= 44;
        this.page.drawLine({ start: { x: M, y: this.y }, end: { x: M + 220, y: this.y }, thickness: 0.7, color: INK });
        this.y -= 3;
        lines.forEach((l, i) => this.text(l, { size: 10, bold: i === 0 }));
    }
    center(c: Center) {
        this.text(c.name, { size: 15, bold: true });
        const info = [c.taxId && `NIT ${c.taxId}`, c.habilitationCode && `Habilitación ${c.habilitationCode}`, c.address, c.phone && `Tel. ${c.phone}`].filter(Boolean).join("  |  ");
        if (info) this.text(info, { size: 9.5, color: SOFT });
        this.rule();
    }
    async bytes(footer: string) {
        const pages = this.doc.getPages();
        pages.forEach((p, i) => p.drawText(this.safe(this.regular, `${footer}   Página ${i + 1} de ${pages.length}`), { x: M, y: 30, size: 8, font: this.regular, color: SOFT }));
        return this.doc.save();
    }
}

export const pdfResponse = (bytes: Uint8Array, name: string) => new NextResponse(new Uint8Array(bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${name}.pdf"`, "Cache-Control": "private, no-store" }
});

export async function consentPdf(f: { id: string; title: string; body: string; company: Center; patientName: string; createdAt: Date; signerName: string | null; signerId: string | null; signature: string | null; signedAt: Date | null; signedBy: string | null; contentHash: string | null; voidedAt: Date | null }) {
    const s = await Sheet.open(f.title);
    s.center(f.company);
    if (f.voidedAt) s.text(`ANULADO el ${when(f.voidedAt)}`, { bold: true, color: RED, gap: 6 });
    s.text(f.title, { size: 16, bold: true, gap: 4 });
    s.pair("Paciente", f.patientName);
    s.y -= 8;
    s.text(f.body, { gap: 6 });
    if (f.signedAt) {
        await s.signature(f.signature, [f.signerName || "", `Documento ${f.signerId}`, `Firmado el ${when(f.signedAt)}`]);
        s.y -= 6;
        s.text(`Firmado en la sesión de ${f.signedBy}. Huella del contenido (SHA-256): ${f.contentHash}`, { size: 8, color: SOFT });
    } else s.text("Pendiente de firma", { bold: true, color: RED });
    return s.bytes(`Consentimiento ${f.id}`);
}

export async function clinicalPdf(d: {
    id: string; kind: DocumentKind; createdAt: Date; voidedAt: Date | null; company: Center; content: DocumentContent; missing: string[];
    patient: { documentType: string | null; documentNumber: string | null; birthDate: string | null; allergies: string | null; user: { name: string | null } };
    professional: { license: string | null; specialty: string | null; signature: string | null; user: { name: string | null } };
}) {
    const s = await Sheet.open(DOCUMENT_LABELS[d.kind]), c = d.content;
    s.center(d.company);
    if (d.voidedAt) s.text(`ANULADO el ${when(d.voidedAt)}`, { bold: true, color: RED, gap: 6 });
    s.text(DOCUMENT_LABELS[d.kind], { size: 16, bold: true, gap: 4 });
    if (d.kind === "RDA") s.text("Borrador interno. No ha sido validado ni enviado a MinSalud.", { bold: true, color: RED, gap: 4 });
    s.pair("Fecha", when(d.createdAt));
    s.pair("Paciente", d.patient.user.name);
    s.pair("Documento", [d.patient.documentType, d.patient.documentNumber].filter(Boolean).join(" "));
    if (d.patient.birthDate) s.pair("Edad", `${ageOn(d.patient.birthDate, d.createdAt)} años`);
    if (d.kind !== "CERTIFICATE") s.pair("Alergias", d.patient.allergies || "Sin registro en la plataforma");
    s.rule();
    s.pair("Motivo de consulta", c.reason);
    if (c.diagnosis || c.code) s.pair("Diagnóstico", [c.code, c.diagnosis].filter(Boolean).join(" - "));
    s.y -= 6;
    c.medicines?.forEach((m, i) => {
        s.room(70);
        s.text(`${i + 1}. ${m.name}`, { bold: true });
        s.text(`Dosis: ${m.dose}. Vía: ${m.route}. Frecuencia: ${m.frequency}.`, { x: M + 16 });
        s.text(`Duración: ${m.duration}. Cantidad total: ${m.quantity}.`, { x: M + 16, gap: 6 });
    });
    if (c.text) { if (d.kind === "PRESCRIPTION") s.text("Indicaciones", { bold: true }); s.text(c.text, { gap: 6 }); }
    if (d.missing.length) { s.text("Pendiente para enviarlo como RDA oficial", { bold: true }); d.missing.forEach((m) => s.text(`- ${m}`)); }
    await s.signature(d.kind === "RDA" ? null : d.professional.signature, [d.professional.user.name || "", d.professional.specialty || "", d.professional.license ? `Registro profesional ${d.professional.license}` : ""].filter(Boolean));
    return s.bytes(`${DOCUMENT_LABELS[d.kind]} ${d.id}`);
}

export async function historyPdf(d: {
    company: Center; patient: { documentType: string | null; documentNumber: string | null; birthDate: string | null; allergies: string | null; insurer: string | null; user: { name: string | null } };
    entries: { at: Date; by: string | null; title: string; text: string; voided: string | null }[];
}) {
    const s = await Sheet.open("Historia clínica"), now = new Date();
    s.center(d.company);
    s.text("Historia clínica", { size: 16, bold: true, gap: 4 });
    s.pair("Paciente", d.patient.user.name);
    s.pair("Documento", [d.patient.documentType, d.patient.documentNumber].filter(Boolean).join(" "));
    if (d.patient.birthDate) s.pair("Edad", `${ageOn(d.patient.birthDate, now)} años`);
    s.pair("Aseguradora", d.patient.insurer);
    s.pair("Alergias", d.patient.allergies || "Sin registro en la plataforma");
    s.pair("Generada", when(now));
    s.text("Las imágenes, fórmulas y consentimientos se descargan aparte.", { size: 9.5, color: SOFT });
    s.rule();
    if (!d.entries.length) s.text("Sin registros.");
    for (const e of d.entries) {
        s.room(56);
        s.text(e.title, { bold: true });
        s.text(`${when(e.at)}, ${e.by || ""}`, { size: 9.5, color: SOFT });
        if (e.voided) s.text(e.voided, { bold: true, color: RED });
        s.text(e.text, { gap: 8 });
    }
    return s.bytes("Historia clínica");
}
