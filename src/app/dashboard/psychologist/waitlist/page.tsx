"use client";

import { useState } from "react";
import {
    Users,
    MessageSquare,
    Search
} from "lucide-react";
import { useEffect } from "react";
import axios from "axios";
import { matches } from "@/lib/people";
import { toast } from "sonner";
import { WaitlistSkeleton } from "@/components/Skeleton";
import { EmptyState } from "@/components/EmptyState";
import { ClipboardX } from "lucide-react";
import Link from "next/link";
import { useBranding } from "@/components/providers/BrandingProvider";
import { openChat } from "@/components/chat/ChatWidget";
import { hasModule, PLAN_MODULES } from "@/lib/specialty";
import { CLINIC_TIMEZONE } from "@/lib/timezone";

const longDate = (d: string) => new Date(d).toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", timeZone: CLINIC_TIMEZONE });

export default function WaitlistPage() {
    const [searchTerm, setSearchTerm] = useState("");
    const [waitlist, setWaitlist] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [removing, setRemoving] = useState<string | null>(null);
    const { branding } = useBranding();

    const remove = async (id: string) => {
        setRemoving(id);
        try {
            await axios.delete("/api/psychologist/waitlist", { params: { id } });
            setWaitlist((list) => list.filter((x) => x.id !== id));
        } catch {
            toast.error("No se pudo quitar de la lista");
        } finally {
            setRemoving(null);
        }
    };

    const fetchWaitlist = async () => {
        try {
            const response = await axios.get("/api/psychologist/waitlist");
            setWaitlist(response.data);
        } catch (error) {
            console.error("Error fetching waitlist:", error);
            toast.error("Error al cargar la lista de espera");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchWaitlist();
    }, []);

    const filteredWaitlist = waitlist.filter((item) => matches(searchTerm, item.name));

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <div className="flex justify-between items-center">
                <div className="bg-white p-8 rounded-[2.5rem] shadow-xl border border-secondary/10 relative overflow-hidden group">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-secondary/5 rounded-full -mr-16 -mt-16 group-hover:scale-150 transition-transform duration-700" />
                    <h2 className="text-3xl font-light text-primary relative z-10">Gestión de Espera</h2>
                    <p className="text-gray-600 mt-2 relative z-10">Pacientes que quieren una cita contigo en un día sin espacios.</p>
                </div>
            </div>

            <div className="bg-white p-8 rounded-[2.5rem] border border-gray-100 shadow-sm space-y-6">
                <div className="relative">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600 w-5 h-5" />
                    <input
                        type="text"
                        placeholder="Buscar paciente en lista..."
                        aria-label="Buscar paciente"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-12 pr-4 py-4 bg-gray-50 border border-transparent rounded-2xl text-gray-900 focus:bg-white focus:border-primary/20 outline-none transition-all"
                    />
                </div>

                <div className="space-y-4">
                    {loading ? (
                        <WaitlistSkeleton />
                    ) : filteredWaitlist.length === 0 ? (
                        <EmptyState
                            title="Sin pacientes en lista"
                            description="Cuando un paciente no encuentre horarios en un día, podrá entrar a esta lista desde «Agendar Cita»."
                            icon={ClipboardX}
                        />
                    ) : (
                        filteredWaitlist.map((item) => (
                            <div key={item.id} className="p-6 rounded-[2rem] bg-gray-50 hover:bg-white border border-transparent hover:border-gray-100 transition-all flex flex-col md:flex-row md:items-center justify-between gap-6 group shadow-none hover:shadow-md">
                                <div className="flex gap-4 items-center min-w-0">
                                    <div className="w-12 h-12 shrink-0 bg-white rounded-2xl flex items-center justify-center text-primary border border-gray-100">
                                        <Users size={24} />
                                    </div>
                                    <div className="min-w-0">
                                        <h4 className="font-semibold text-gray-800 break-words">{item.name}</h4>
                                        {item.preferredDate && (
                                            <p className="text-sm text-gray-700 mt-1">Quiere cita el {longDate(item.preferredDate)}</p>
                                        )}
                                        <p className="text-sm text-gray-600 mt-1">En espera desde el {longDate(item.addedDate)}</p>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    {hasModule(branding.modules, PLAN_MODULES.CHAT) && (
                                        <button type="button" onClick={() => openChat(item.userId)} className="min-h-11 flex items-center gap-2 px-4 bg-primary text-white rounded-xl text-sm font-semibold hover:bg-primary-dark transition-all">
                                            <MessageSquare size={16} /> Escribirle
                                        </button>
                                    )}
                                    <Link href={`/dashboard/psychologist/patients/${item.patientId}`} className="min-h-11 flex items-center px-4 bg-white border border-gray-300 rounded-xl text-sm font-semibold text-gray-800">Ver ficha</Link>
                                    <button type="button" onClick={() => remove(item.id)} disabled={removing === item.id} className="min-h-11 px-3 text-sm font-semibold text-gray-700 disabled:opacity-50">Quitar de la lista</button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}
