"use client";

import { useState, useEffect } from "react";
import { Search, Users } from "lucide-react";
import axios from "axios";
import Link from "next/link";
import { day } from "@/components/patient-file/shared";
import { matches } from "@/lib/people";
import { TableSkeleton, CardSkeleton } from "@/components/Skeleton";
import { EmptyState } from "@/components/EmptyState";
import { useBranding } from "@/components/providers/BrandingProvider";
import { sessionLabel } from "@/lib/specialty";

export default function PsychologistPatientsPage() {
    const { branding } = useBranding();
    const sessionsLabel = sessionLabel(branding.specialty);
    const [patients, setPatients] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");

    useEffect(() => {
        fetchPatients();
    }, []);

    const fetchPatients = async () => {
        try {
            const response = await axios.get("/api/psychologist/patients");
            setPatients(response.data);
        } catch (error) {
            console.error("Error fetching patients:", error);
        } finally {
            setLoading(false);
        }
    };

    const filteredPatients = patients.filter((p) => matches(searchTerm, p.name, p.email, p.phone, p.documentNumber));

    return (
        <div className="max-w-7xl animate-in fade-in duration-500 pb-20">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-6">
                <div>
                    <h2 className="text-3xl font-light text-gray-800">Mis Pacientes</h2>
                    <p className="text-gray-600 mt-1">Gestiona la información y el historial clínico de tus pacientes asignados.</p>
                </div>
            </div>

            <div className="bg-white p-4 md:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-6">
                <div className="flex flex-col md:flex-row gap-4 items-center justify-between border-b border-gray-50 pb-6">
                    <div className="relative flex-1 w-full">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600 w-5 h-5" />
                        <input
                            type="text"
                            placeholder="Buscar por nombre, teléfono o cédula"
                            aria-label="Buscar paciente"
                            className="w-full pl-12 pr-4 py-4 bg-gray-50 border border-transparent rounded-2xl text-gray-900 focus:bg-white focus:border-primary/20 outline-none transition-all"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                </div>

                <div className="overflow-x-auto">
                    {loading ? (
                        <div className="w-full">
                            <div className="hidden md:block"><TableSkeleton /></div>
                            <div className="md:hidden block"><CardSkeleton /></div>
                        </div>
                    ) : filteredPatients.length === 0 ? (
                        patients.length ? <EmptyState title="Ningún paciente coincide" description={`No encontramos «${searchTerm}» por nombre, correo, teléfono ni cédula.`} icon={Search} />
                            : <EmptyState title="Sin pacientes asignados" description="Administración te los asigna desde Gestionar Usuarios." icon={Users} />
                    ) : (
                        <ul className="divide-y divide-gray-200">
                            {filteredPatients.map((p) => (
                                <li key={p.id}><Link href={`/dashboard/psychologist/patients/${p.id}`} className="flex flex-wrap items-center gap-x-6 gap-y-1 py-4 px-2 rounded-xl hover:bg-gray-50">
                                    <span className="grow min-w-0"><span className="block font-semibold text-gray-900 break-words">{p.name}</span><span className="block text-sm text-gray-700 break-all">{[p.phone, p.email].filter(Boolean).join(", ") || "Sin contacto"}</span></span>
                                    <span className="text-sm text-gray-800">{p.lastAppointment ? `Última cita: ${day(p.lastAppointment.startTime)}` : "Sin citas todavía"}</span>
                                    <span className={`px-3 py-1.5 rounded-xl text-sm font-semibold ${p.therapyBalance > 0 ? "bg-green-50 text-green-900" : "bg-red-50 text-red-900"}`}>{p.therapyBalance} {sessionsLabel.toLowerCase()}</span>
                                </Link></li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    );
}

