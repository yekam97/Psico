import { type DocumentContent, DOCUMENT_TYPES } from "./documents";

interface Person { documentType: string | null; documentNumber: string | null; user: { name: string | null } }
export interface RdaSource {
    id: string; createdAt: Date;
    company: { name: string; taxId: string | null; habilitationCode: string | null };
    patient: Person & { birthDate: string | null; sex: string | null; municipality: string | null; insurer: string | null; allergies: string | null };
    professional: Person & { license: string | null };
}

/**
 * Borrador del Resumen Digital de Atención (consulta externa) en FHIR R4. NO
 * es un RDA válido para MinSalud: la guía oficial (vulcano.ihcecol.gov.co)
 * exige perfiles, códigos y extensiones que la app aún no recoge, y el envío
 * requiere credenciales del centro. `missing` dice qué falta.
 */
export function buildRda(d: RdaSource, c: DocumentContent) {
    const missing: string[] = [];
    const need = (v: unknown, label: string) => { if (!v) missing.push(label); };
    need(d.company.habilitationCode, "Código de habilitación del centro");
    need(d.company.taxId, "NIT del centro");
    need(d.professional.documentNumber, "Documento del profesional");
    need(d.professional.license, "Registro profesional");
    need(d.patient.documentType && d.patient.documentNumber, "Documento del paciente");
    need(d.patient.birthDate, "Fecha de nacimiento");
    need(d.patient.sex, "Sexo del paciente");
    need(d.patient.municipality, "Municipio de residencia");
    need(d.patient.insurer, "EPS o aseguradora");
    missing.push("Etnia, discapacidad, zona de residencia y nacionalidad", "Credenciales de MinSalud y validación con su plataforma");

    const person = (p: Person) => ({
        identifier: p.documentNumber ? [{
            use: "official",
            type: { coding: p.documentType ? [{ system: "https://fhir.minsalud.gov.co/rda/CodeSystem/ColombianPersonIdentifier", code: p.documentType, display: DOCUMENT_TYPES[p.documentType] }] : [] },
            value: p.documentNumber
        }] : [],
        name: [{ use: "official", text: p.user.name || "" }]
    });
    const at = d.createdAt.toISOString(), ref = (id: string) => ({ reference: `#${id}` });
    const section = (title: string, ids: string[]) => ids.length ? { title, entry: ids.map(ref) } : { title, emptyReason: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/list-empty-reason", code: "unavailable" }] } };
    const allergy = d.patient.allergies?.trim();
    const resources: Record<string, unknown>[] = [
        {
            resourceType: "Composition", id: "Composition-0", status: "preliminary", type: { text: "Resumen Digital de Atención, consulta externa (borrador)" },
            date: at, title: "Borrador RDA consulta externa", subject: ref("Patient-0"), author: [ref("Practitioner-0")], custodian: ref("Organization-0"), encounter: ref("Encounter-0"),
            section: [
                section("Diagnósticos de condiciones", ["Condition-0"]),
                section("Alergias e intolerancias", allergy ? ["AllergyIntolerance-0"] : []),
                ...["Pagadores", "Otros datos demográficos", "Incapacidad", "Medicamentos", "Factores de riesgo", "Órdenes, prescripciones o solicitudes de servicio", "Documentos de soporte"].map((t) => section(t, []))
            ]
        },
        { resourceType: "Patient", id: "Patient-0", active: true, ...person(d.patient), ...(d.patient.sex ? { gender: d.patient.sex === "M" ? "male" : "female" } : {}), ...(d.patient.birthDate ? { birthDate: d.patient.birthDate } : {}), ...(d.patient.municipality ? { address: [{ use: "home", type: "physical", city: d.patient.municipality }] } : {}) },
        { resourceType: "Practitioner", id: "Practitioner-0", ...person(d.professional) },
        { resourceType: "Organization", id: "Organization-0", name: d.company.name, identifier: [d.company.habilitationCode, d.company.taxId].filter(Boolean).map((value) => ({ value })) },
        { resourceType: "Encounter", id: "Encounter-0", status: "finished", class: { system: "http://terminology.hl7.org/CodeSystem/v3-ActCode", code: "AMB" }, subject: ref("Patient-0"), participant: [{ individual: ref("Practitioner-0") }], serviceProvider: ref("Organization-0"), period: { start: at }, reasonCode: [{ text: c.reason || "" }] },
        { resourceType: "Condition", id: "Condition-0", subject: ref("Patient-0"), encounter: ref("Encounter-0"), code: { coding: [{ system: "http://hl7.org/fhir/sid/icd-10", code: c.code }], text: c.diagnosis }, ...(c.text ? { note: [{ text: c.text }] } : {}) },
        ...(allergy ? [{ resourceType: "AllergyIntolerance", id: "AllergyIntolerance-0", patient: ref("Patient-0"), code: { text: allergy } }] : [])
    ];
    return { missing, bundle: { resourceType: "Bundle", type: "document", identifier: { value: d.id }, timestamp: at, entry: resources.map((resource) => ({ resource })) } };
}
