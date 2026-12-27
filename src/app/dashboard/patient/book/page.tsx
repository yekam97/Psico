"use client";

import { useState, useEffect } from "react";
import {
    ArrowLeft,
    Calendar as CalendarIcon,
    Video,
    MapPin,
    CheckCircle2,
    Search
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import axios from "axios";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { toLocalDateInputValue } from "@/lib/date-input";
import { useBranding } from "@/components/providers/BrandingProvider";
import { professionalLabel } from "@/lib/specialty";

function getMinDate(): string {
    return toLocalDateInputValue(new Date());
}

function getMaxDate(): string {
    const now = new Date();
    now.setMonth(now.getMonth() + 2);
    return toLocalDateInputValue(now);
}

function formatTimeSlot(time24: string): string {
    const [hours, minutes] = time24.split(":").map(Number);
    const period = hours >= 12 ? "PM" : "AM";
    const hours12 = hours % 12 || 12;
    return `${String(hours12).padStart(2, "0")}:${String(minutes).padStart(2, "0")} ${period}`;
}

export default function BookAppointmentPage() {
    const { branding } = useBranding();
    const proLabel = professionalLabel(branding.specialty);
    const [step, setStep] = useState(1);
    const [selectedDoc, setSelectedDoc] = useState<any>(null);
    const [modality, setModality] = useState<"VIRTUAL" | "IN_PERSON">("VIRTUAL");
    const [selectedTime, setSelectedTime] = useState<string | null>(null);
    const [selectedDate, setSelectedDate] = useState<string>(getMinDate());
    const router = useRouter();

    const [doctors, setDoctors] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [availableSlots, setAvailableSlots] = useState<string[]>([]);
    const [loadingSlots, setLoadingSlots] = useState(false);
    const [noAvailability, setNoAvailability] = useState(false);
    const [search, setSearch] = useState("");
    // Días en los que el paciente ya pidió que le avisen, como "profesional|fecha"
    const [waiting, setWaiting] = useState<string[]>([]);
    const [joining, setJoining] = useState(false);

    const clean = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const visibleDoctors = doctors.filter((d) => clean(`${d.name} ${d.specialty}`).includes(clean(search.trim())));

    const joinWaitlist = async () => {
        setJoining(true);
        try {
            await axios.post("/api/patient/waitlist", { psychologistId: selectedDoc.id, date: selectedDate });
            setWaiting((w) => [...w, `${selectedDoc.id}|${selectedDate}`]);
        } catch (error: any) {
            toast.error(error.response?.data?.error || "No se pudo guardar tu solicitud");
        } finally {
            setJoining(false);
        }
    };

    const fetchPsychologists = async () => {
        try {
            const response = await axios.get("/api/patient/psychologists");
            setDoctors(response.data);
        } catch (error) {
            console.error("Error fetching psychologists:", error);
            toast.error(`Error al cargar ${proLabel.toLowerCase()}s asignados`);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchPsychologists();
    }, []);

    const fetchAvailability = async (psychologistId: string, date: string) => {
        setLoadingSlots(true);
        setAvailableSlots([]);
        setNoAvailability(false);
        setSelectedTime(null);
        try {
            const response = await axios.get(`/api/patient/availability/${psychologistId}?date=${date}`);
            if (response.data.slots.length === 0) {
                setNoAvailability(true);
            } else {
                setAvailableSlots(response.data.slots);
            }
        } catch (error) {
            console.error("Error fetching availability:", error);
            toast.error("Error al cargar disponibilidad");
        } finally {
            setLoadingSlots(false);
        }
    };

    useEffect(() => {
        if (selectedDoc && selectedDate && step === 2) {
            fetchAvailability(selectedDoc.id, selectedDate);
        }
    }, [selectedDoc, selectedDate, step]);

    const handleNext = (doc: any) => {
        setSelectedDoc(doc);
        setStep(2);
    };

    return (
        <div className="max-w-4xl mx-auto animate-in fade-in duration-500">
            <Link href="/dashboard" className="flex items-center gap-2 text-gray-500 hover:text-primary transition-colors mb-8">
                <ArrowLeft size={20} /> Volver al Resumen
            </Link>

            <div className="bg-white p-10 rounded-[2.5rem] shadow-xl border border-gray-100 relative overflow-hidden">
                {/* Progress Bar */}
                <div className="absolute top-0 left-0 h-1 bg-primary/20 w-full">
                    <div
                        className="h-full bg-primary transition-all duration-500"
                        style={{ width: `${(step / 3) * 100}%` }}
                    />
                </div>

                {step === 1 && (
                    <div className="space-y-8">
                        <div>
                            <h2 className="text-3xl font-light text-gray-800">Selecciona tu {proLabel}</h2>
                            <p className="text-gray-500 mt-2">Busca el profesional que mejor se adapte a tus necesidades.</p>
                        </div>

                        <div className="relative">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Buscar por especialidad o nombre..."
                                aria-label="Buscar profesional"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="w-full pl-12 pr-4 py-4 bg-gray-50 rounded-2xl border border-gray-100 outline-none focus:ring-2 focus:ring-primary/20 text-gray-900"
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {loading ? (
                                <div className="col-span-full flex justify-center py-20">
                                    <Loader2 className="animate-spin text-primary" size={40} />
                                </div>
                            ) : doctors.length === 0 ? (
                                <div className="col-span-full text-center py-20 bg-gray-50 rounded-[2rem] border border-dashed border-gray-200">
                                    <p className="text-gray-500">No tienes {proLabel.toLowerCase()}s asignados actualmente.</p>
                                    <p className="text-xs text-gray-400 mt-2">Contacta con administración para que te asignen un profesional.</p>
                                </div>
                            ) : visibleDoctors.length === 0 ? (
                                <p className="col-span-full text-center py-12 text-gray-600">Ningún profesional coincide con «{search}».</p>
                            ) : (
                                visibleDoctors.map((doc) => (
                                    <div
                                        key={doc.id}
                                        onClick={() => handleNext(doc)}
                                        className="p-6 rounded-3xl border border-gray-100 hover:border-primary/40 hover:bg-primary/5 transition-all cursor-pointer group"
                                    >
                                        <div className="flex justify-between items-start mb-4">
                                            <div className="w-12 h-12 bg-sage/20 rounded-2xl flex items-center justify-center text-primary font-bold uppercase">
                                                {doc.name.charAt(0)}
                                            </div>
                                        </div>
                                        <h4 className="font-semibold text-gray-800">{doc.name}</h4>
                                        <p className="text-sm text-gray-500 mt-1">{doc.specialty}</p>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                )}

                {step === 2 && (
                    <div className="space-y-8">
                        <div>
                            <h2 className="text-3xl font-light text-gray-800">Horario y Modalidad</h2>
                            <p className="text-gray-500 mt-2">Sesión con <strong>{selectedDoc?.name}</strong></p>
                        </div>

                        <div className="flex gap-4">
                            {(["VIRTUAL", "IN_PERSON"] as const).map((m) => (
                                <button
                                    key={m}
                                    onClick={() => setModality(m)}
                                    className={`flex-1 p-6 rounded-3xl border transition-all flex flex-col items-center gap-3 ${modality === m ? "bg-primary text-white border-primary" : "bg-gray-50 text-gray-500 border-gray-100 hover:bg-white"
                                        }`}
                                >
                                    {m === "VIRTUAL" ? <Video /> : <MapPin />}
                                    <span className="font-medium">{m === "VIRTUAL" ? "Virtual (Google Meet)" : "Presencial (En Clínica)"}</span>
                                </button>
                            ))}
                        </div>

                        <div className="space-y-4">
                            <h4 className="font-medium text-gray-700 flex items-center gap-2">
                                <CalendarIcon size={18} />
                                Selecciona una fecha
                            </h4>
                            <input
                                type="date"
                                value={selectedDate}
                                min={getMinDate()}
                                max={getMaxDate()}
                                onChange={(e) => setSelectedDate(e.target.value)}
                                className="w-full p-4 rounded-2xl border border-gray-100 bg-gray-50 outline-none focus:ring-2 focus:ring-primary/20 text-gray-900"
                            />
                        </div>

                        <div className="space-y-4">
                            <h4 className="font-medium text-gray-700">
                                Horarios Disponibles para {new Date(selectedDate + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}
                            </h4>
                            {loadingSlots ? (
                                <div className="flex justify-center py-8">
                                    <Loader2 className="animate-spin text-primary" size={32} />
                                </div>
                            ) : noAvailability ? (
                                <div className="text-center py-8 bg-gray-50 rounded-2xl border border-dashed border-gray-200">
                                    <p className="text-gray-500">No hay horarios disponibles para esta fecha.</p>
                                    <p className="text-sm text-gray-600 mt-2">Prueba con otro día o entra a la lista de espera.</p>
                                    {waiting.includes(`${selectedDoc?.id}|${selectedDate}`) ? (
                                        <p className="mt-4 font-semibold text-gray-800">Estás en la lista. {selectedDoc?.name} verá tu solicitud.</p>
                                    ) : (
                                        <button type="button" onClick={joinWaitlist} disabled={joining} className="mt-4 min-h-11 px-5 rounded-xl bg-primary text-white font-semibold disabled:opacity-60">Entrar a la lista de espera</button>
                                    )}
                                </div>
                            ) : (
                                <div className="grid grid-cols-3 gap-3">
                                    {availableSlots.map((time) => (
                                        <button
                                            key={time}
                                            type="button"
                                            onClick={() => setSelectedTime(time)}
                                            className={`py-3 rounded-xl border transition-all text-sm font-medium ${selectedTime === time
                                                    ? 'border-primary text-primary bg-primary/5'
                                                    : 'border-gray-100 text-gray-700 hover:border-primary hover:text-primary bg-gray-50 hover:bg-white'
                                                }`}
                                        >
                                            {formatTimeSlot(time)}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        <button
                            disabled={submitting || !selectedTime}
                            onClick={async () => {
                                if (!selectedTime) {
                                    toast.error("Por favor selecciona un horario");
                                    return;
                                }
                                setSubmitting(true);
                                try {
                                    await axios.post("/api/patient/appointments", {
                                        psychologistId: selectedDoc.id,
                                        startTime: `${selectedDate}T${selectedTime}:00`,
                                        type: modality,
                                        notes: "Cita agendada por el paciente"
                                    });
                                    setStep(3);
                                } catch (error: any) {
                                    toast.error(error.response?.data?.error || "Error al agendar cita");
                                } finally {
                                    setSubmitting(false);
                                }
                            }}
                            className="w-full bg-primary text-white py-4 rounded-2xl font-bold hover:bg-primary-dark transition-all shadow-lg flex items-center justify-center gap-2"
                        >
                            {submitting && <Loader2 className="animate-spin" size={20} />}
                            Confirmar Cita
                        </button>

                        <button onClick={() => setStep(1)} className="text-sm text-primary hover:underline font-medium block mx-auto">Volver a Profesionales</button>
                    </div>
                )}

                {step === 3 && (
                    <div className="text-center py-12 space-y-6">
                        <div className="w-24 h-24 bg-green-50 text-green-500 rounded-full flex items-center justify-center mx-auto mb-6 scale-up-center">
                            <CheckCircle2 size={48} />
                        </div>
                        <h2 className="text-3xl font-light text-gray-800">¡Cita Programada!</h2>
                        <div className="bg-gray-50 p-6 rounded-3xl max-w-sm mx-auto text-left">
                            <p className="text-sm text-gray-500 mb-2 font-medium uppercase tracking-wider">Detalles de la Cita</p>
                            <p className="font-bold text-gray-800">{selectedDoc?.name}</p>
                            <p className="text-sm text-primary font-medium mt-1">
                                {new Date(selectedDate + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}, {selectedTime ? formatTimeSlot(selectedTime) : ''}
                            </p>
                            <p className="text-sm text-gray-500 mt-2 flex items-center gap-2">
                                {modality === 'VIRTUAL' ? <Video size={14} /> : <MapPin size={14} />}
                                {modality === 'VIRTUAL' ? 'Virtual (Link enviado por Email)' : 'Presencial (Sede Centro)'}
                            </p>
                        </div>
                        <div className="pt-8">
                            <button
                                onClick={() => router.push("/dashboard/patient")}
                                className="bg-primary text-white px-8 py-4 rounded-2xl font-medium shadow-lg hover:bg-primary-dark transition-all"
                            >
                                Ir a mis citas
                            </button>
                        </div>
                    </div>
                )}
            </div>

            <style jsx>{`
        .scale-up-center {
          animation: scale-up-center 0.4s cubic-bezier(0.390, 0.575, 0.565, 1.000) both;
        }
        @keyframes scale-up-center {
          0% { transform: scale(0.5); }
          100% { transform: scale(1); }
        }
      `}</style>
        </div >
    );
}
