"use client";

import { useState, useEffect, useMemo } from "react";
import { Loader2, Lock } from "lucide-react";
import axios from "axios";
import { toast } from "sonner";
import NotesPanel, { type Note } from "./NotesPanel";
import GrowthChart from "./GrowthChart";
import { Loading } from "@/components/patient-file/shared";
import { isDentalSpecialty, isOptometrySpecialty, hasModule, PLAN_MODULES } from "@/lib/specialty";
import Odontogram, { ToothRecordEntry } from "@/components/dental/Odontogram";
import OptometryRecordPanel, { OptometryRecordEntry } from "@/components/optometry/OptometryRecordPanel";
import VoiceChart from "@/components/voice/VoiceChart";
import { ToothImages } from "@/components/patient-file/Images";
import { bodyOf } from "@/lib/voice/body";
import { decodeNote, describe, signed, type Finding } from "@/lib/voice/parser";

const num = (v: string | null) => {
    const n = parseFloat((v ?? "").replace(",", ".").replace("−", "-"));
    return Number.isFinite(n) ? n : undefined;
};

interface AssignedProfessional {
    id: string;
    name: string;
}

interface ClinicalDocumentationPanelProps {
    patientId: string;
    specialty: string | null;
    modules: string[] | null;
    /** Only relevant when viewing as ADMIN — who this entry gets attributed to. */
    assignedProfessionals?: AssignedProfessional[];
}

export default function ClinicalDocumentationPanel({ patientId, specialty, modules, assignedProfessionals }: ClinicalDocumentationPanelProps) {
    const isDental = isDentalSpecialty(specialty);
    const isOptometry = isOptometrySpecialty(specialty);
    const showOdontogram = isDental && hasModule(modules, PLAN_MODULES.ODONTOGRAM);
    const showOptometryRecord = isOptometry && hasModule(modules, PLAN_MODULES.OPTOMETRY_RECORD);

    // Admin needs to say which assigned professional an entry is written on
    // behalf of; a lone professional viewing their own patient never needs
    // this (the API infers it from their session).
    const needsAttribution = !!assignedProfessionals;
    const [attributedTo, setAttributedTo] = useState(assignedProfessionals?.[0]?.id || "");

    const [notes, setNotes] = useState<Note[]>([]);
    const [failed, setFailed] = useState(false);
    const [toothRecords, setToothRecords] = useState<ToothRecordEntry[]>([]);
    const [optometryRecords, setOptometryRecords] = useState<OptometryRecordEntry[]>([]);
    const [loading, setLoading] = useState(true);

    const notesUrl = `/api/psychologist/notes/${patientId}`;
    const endpoint = showOdontogram
        ? `/api/professional/tooth-records/${patientId}`
        : showOptometryRecord
            ? `/api/professional/optometry-records/${patientId}`
            : notesUrl;

    // `quiet` recarga sin desmontar la pantalla, para no perder lo dictado.
    const fetchData = async (quiet = false) => {
        if (!quiet) setLoading(true);
        try {
            const [res, written] = await Promise.all([axios.get(endpoint), endpoint === notesUrl ? null : axios.get(notesUrl)]);
            if (showOdontogram) setToothRecords(res.data);
            else if (showOptometryRecord) setOptometryRecords(res.data);
            setNotes((written ?? res).data);
            setFailed(false);
        } catch (error) {
            console.error("Error fetching clinical documentation:", error);
            if (!quiet) setFailed(true);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [patientId, showOdontogram, showOptometryRecord]);

    const attributionPayload = needsAttribution ? { psychologistId: attributedTo } : {};

    const handleAddToothRecord = async (toothNumber: number, procedure: string) => {
        await axios.post(endpoint, { toothNumber, procedure, ...attributionPayload });
    };

    // Un examen dictado se guarda como un solo registro con ambos ojos.
    const handleSaveEyes = async (findings: Finding[]) => {
        const data: Record<string, string> = {};
        for (const f of findings) {
            if (f.sph !== undefined) data[`${f.eye}Sphere`] = signed(f.sph);
            if (f.cyl !== undefined) data[`${f.eye}Cylinder`] = signed(f.cyl);
            if (f.ax !== undefined) data[`${f.eye}Axis`] = String(f.ax);
            if (f.av) data[`${f.eye}VisualAcuity`] = f.av;
        }
        await axios.post(endpoint, { ...data, ...attributionPayload });
        fetchData(true);
        return [];
    };

    // Lo dictado en una sesión queda como una sola nota, una línea por hallazgo.
    const handleSaveNote = async (findings: Finding[]) => {
        await axios.post(endpoint, { content: findings.map(describe).join("\n"), ...attributionPayload });
        fetchData(true);
        return [];
    };

    const noteArea = specialty === "PSYCHOLOGY" ? "psico" : "med";
    const savedNotes = useMemo(() => {
        const perNote = [...notes].reverse().filter((n) => !n.voidedAt).map((n) => decodeNote(n.content, noteArea).map((f) => ({ ...f, at: n.createdAt }))).filter((f) => f.length);
        // En psicología el dibujo compara la última sesión con la anterior.
        return noteArea === "med" ? perNote.flat() : perNote.slice(-2).flatMap((f, i, a) => f.map((x) => ({ ...x, old: a.length > 1 && i === 0 })));
    }, [notes, noteArea]);
    const savedEyes = useMemo(() => [...optometryRecords].reverse().flatMap((r): Finding[] => [
        { k: "eye", eye: "od", sph: num(r.odSphere), cyl: num(r.odCylinder), ax: num(r.odAxis), av: r.odVisualAcuity || undefined },
        { k: "eye", eye: "os", sph: num(r.osSphere), cyl: num(r.osCylinder), ax: num(r.osAxis), av: r.osVisualAcuity || undefined },
    ]), [optometryRecords]);

    const handleAddOptometryRecord = async (data: Record<string, string>) => {
        try {
            await axios.post(endpoint, { ...data, ...attributionPayload });
            toast.success("Registro guardado");
            fetchData();
        } catch (error: any) {
            toast.error(error.response?.data?.error || "Error al guardar el registro");
        }
    };

    const attributionPicker = needsAttribution && assignedProfessionals && assignedProfessionals.length > 0 && (
        <div className="flex items-center gap-3 p-4 bg-primary/5 border border-primary/10 rounded-2xl">
            <label className="text-xs font-bold text-gray-600 uppercase tracking-wider shrink-0">Registrar como</label>
            {assignedProfessionals.length === 1 ? (
                <span className="text-sm font-bold text-primary">{assignedProfessionals[0].name}</span>
            ) : (
                <select
                    value={attributedTo}
                    onChange={(e) => setAttributedTo(e.target.value)}
                    className="flex-1 bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900 outline-none focus:border-primary/40"
                >
                    {assignedProfessionals.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                </select>
            )}
        </div>
    );

    if (loading) {
        return (
            <div className="flex justify-center py-20">
                <Loader2 className="animate-spin text-primary" size={32} />
            </div>
        );
    }

    if (failed) return <Loading failed retry={() => fetchData()} />;

    if (needsAttribution && (!assignedProfessionals || assignedProfessionals.length === 0)) {
        return (
            <div className="bg-white p-8 rounded-[3rem] border border-dashed border-gray-200 text-center text-gray-600">
                Este paciente no tiene {isDental ? "un odontólogo" : isOptometry ? "un optómetra" : "un profesional"} asignado todavía.
            </div>
        );
    }

    if (showOdontogram) {
        return (
            <div className="space-y-6">
                {attributionPicker}
                <Odontogram draftKey={patientId} ortho={specialty === "ORTHODONTICS"} records={toothRecords} onAddRecord={handleAddToothRecord} onSaved={() => fetchData(true)} renderTooth={(tooth) => <ToothImages patientId={patientId} tooth={tooth} />} />
                <NotesPanel patientId={patientId} notes={notes} extra={attributionPayload} onDone={() => fetchData(true)} hint={specialty === "ORTHODONTICS" ? "Aquí van arcos, elásticos y activaciones. Ej.: «Arco 16 NiTi superior, elásticos clase II»." : undefined} />
            </div>
        );
    }

    if (showOptometryRecord) {
        return (
            <div className="space-y-6">
                {attributionPicker}
                <VoiceChart draftKey={patientId} area="opto" saved={savedEyes} onSave={handleSaveEyes} />
                <OptometryRecordPanel records={optometryRecords} onAddRecord={handleAddOptometryRecord} />
                <NotesPanel patientId={patientId} notes={notes} extra={attributionPayload} onDone={() => fetchData(true)} />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {(isDental || isOptometry) && (
                <div className="flex items-center gap-4 p-6 bg-secondary/10 border border-secondary/20 rounded-[2rem]">
                    <div className="p-3 bg-secondary/20 rounded-2xl text-secondary-dark shrink-0">
                        <Lock size={20} />
                    </div>
                    <div>
                        <p className="text-sm font-bold text-gray-800">
                            {isDental ? "El Odontograma" : "El Registro de Optometría"} no está incluido en tu plan actual
                        </p>
                        <p className="text-xs text-gray-600 mt-1">Mientras tanto puedes seguir documentando las sesiones con notas de texto. Contacta a la plataforma para actualizar tu plan.</p>
                    </div>
                </div>
            )}
            {attributionPicker}
            {!isDental && !isOptometry && <VoiceChart draftKey={patientId} area={noteArea} body={bodyOf(specialty)} saved={savedNotes} onSave={handleSaveNote} />}
            {specialty === "PEDIATRICS" && <GrowthChart notes={notes} />}
            <NotesPanel patientId={patientId} notes={notes} extra={attributionPayload} onDone={() => fetchData(true)} />
        </div>
    );
}
