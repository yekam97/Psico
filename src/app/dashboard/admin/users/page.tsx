"use client";

import { useState, useEffect } from "react";
import {
    Users,
    Search,
    UserPlus,
    MoreVertical,
    Mail,
    Phone,
    Calendar as CalendarIcon,
    ShieldCheck,
    X,
    Loader2,
    Trash2,
    Edit2,
    Activity,
    CalendarCheck,
    StickyNote
} from "lucide-react";
import Link from "next/link";
import axios from "axios";
import ScheduleEditor from "@/components/schedule/ScheduleEditor";
import { matches } from "@/lib/people";
import { toast } from "sonner";
import { TableSkeleton, CardSkeleton } from "@/components/Skeleton";
import { EmptyState } from "@/components/EmptyState";
import { Users as UsersIcon } from "lucide-react";
import { toLocalDateInputValue } from "@/lib/date-input";
import { useBranding } from "@/components/providers/BrandingProvider";
import { professionalLabel, sessionLabel, hasModule, PLAN_MODULES } from "@/lib/specialty";

interface UserProfile {
    id: string;
    phone: string | null;
    documentNumber?: string | null;
    therapyInventory?: {
        remaining: number;
        totalAssigned: number;
    };
    assignedPsychologists?: Array<{
        psychologistId: string;
        psychologist: {
            user: { name: string };
        }
    }>;
}

interface User {
    id: string;
    email: string;
    name: string | null;
    role: "ADMIN" | "PSYCHOLOGIST" | "PATIENT";
    portalAccess: boolean;
    guardianId?: string | null;
    guardianName?: string | null;
    hasSchedule?: boolean;
    createdAt: string;
    profile: UserProfile | null;
}

export default function AdminUsersPage() {
    const { branding } = useBranding();
    const proLabel = professionalLabel(branding.specialty);
    const sessionsLabel = sessionLabel(branding.specialty);
    const hasPortalAccessModule = hasModule(branding.modules, PLAN_MODULES.PORTAL_ACCESS);
    const roleLabel = (role: User["role"]) => role === "ADMIN" ? "Admin" : role === "PSYCHOLOGIST" ? proLabel : "Paciente";
    const [users, setUsers] = useState<User[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [roleFilter, setRoleFilter] = useState("ALL");
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isTherapyModalOpen, setIsTherapyModalOpen] = useState(false);
    const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
    const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<User | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [historyData, setHistoryData] = useState<any[]>([]);
    const [loadingHistory, setLoadingHistory] = useState(false);

    // Therapy form state
    const [therapyData, setTherapyData] = useState({
        amount: 1,
        notes: ""
    });

    // Form state
    const [formData, setFormData] = useState({
        email: "",
        password: "",
        name: "",
        role: "PATIENT",
        phone: "",
        psychologistIds: [] as string[],
        guardianId: ""
    });
    const [scheduleOf, setScheduleOf] = useState<User | null>(null);
    const closeAll = () => { setIsModalOpen(false); setIsTherapyModalOpen(false); setIsHistoryModalOpen(false); setIsBookingModalOpen(false); setScheduleOf(null); };
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeAll(); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    const [bookingData, setBookingData] = useState({
        psychologistId: "",
        date: toLocalDateInputValue(new Date()),
        time: "",
        type: "VIRTUAL" as "VIRTUAL" | "IN_PERSON",
        notes: "Cita programada por administración"
    });

    // Availability state for booking modal
    const [availableSlots, setAvailableSlots] = useState<string[]>([]);
    const [loadingSlots, setLoadingSlots] = useState(false);
    const [noAvailability, setNoAvailability] = useState(false);

    // Helper functions for date constraints (3 months for admin)
    function getMinDate(): string {
        return toLocalDateInputValue(new Date());
    }

    function getMaxDate(): string {
        const now = new Date();
        now.setMonth(now.getMonth() + 3);
        return toLocalDateInputValue(now);
    }

    function formatTimeSlot(time24: string): string {
        const [hours, minutes] = time24.split(":").map(Number);
        const period = hours >= 12 ? "PM" : "AM";
        const hours12 = hours % 12 || 12;
        return `${String(hours12).padStart(2, "0")}:${String(minutes).padStart(2, "0")} ${period}`;
    }

    // Fetch availability when psychologist or date changes
    useEffect(() => {
        const fetchAvailability = async () => {
            if (!bookingData.psychologistId || !bookingData.date || !isBookingModalOpen) {
                setAvailableSlots([]);
                setNoAvailability(false);
                return;
            }

            setLoadingSlots(true);
            setNoAvailability(false);
            setAvailableSlots([]);
            setBookingData(prev => ({ ...prev, time: "" }));

            try {
                const response = await axios.get(
                    `/api/admin/availability/${bookingData.psychologistId}?date=${bookingData.date}`
                );
                const slots = response.data.slots || [];
                setAvailableSlots(slots);
                setNoAvailability(slots.length === 0);
            } catch (error) {
                console.error("Error fetching availability:", error);
                setNoAvailability(true);
            } finally {
                setLoadingSlots(false);
            }
        };

        fetchAvailability();
    }, [bookingData.psychologistId, bookingData.date, isBookingModalOpen]);

    const fetchUsers = async () => {
        try {
            const response = await axios.get("/api/admin/users");
            setUsers(response.data);
        } catch (error) {
            console.error("Error fetching users:", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchUsers();
        // La guía de primeros pasos llega con ?crear= o ?ver=
        const q = new URLSearchParams(window.location.search), role = q.get("crear") || q.get("ver");
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (role === "PSYCHOLOGIST" || role === "PATIENT") { setRoleFilter(role); if (q.get("crear")) { setFormData((f) => ({ ...f, role })); setIsModalOpen(true); } }
    }, []);

    const psychologists = users.filter(u => u.role === "PSYCHOLOGIST");

    const handleOpenModal = (user: User | null = null, role = "PATIENT") => {
        if (user) {
            setEditingUser(user);
            setFormData({
                email: user.email,
                password: "", // Don't show password
                name: user.name || "",
                role: user.role,
                phone: user.profile?.phone || "",
                psychologistIds: user.profile?.assignedPsychologists?.map(a => (a as any).psychologistId) || [],
                guardianId: user.guardianId || ""
            });
        } else {
            setEditingUser(null);
            setFormData({
                email: "",
                password: "",
                name: "",
                role,
                phone: "",
                psychologistIds: role === "PATIENT" && psychologists.length === 1 && psychologists[0].profile ? [psychologists[0].profile.id] : [],
                guardianId: ""
            });
        }
        setIsModalOpen(true);
    };

    const handleDelete = async (id: string) => {
        if (!confirm("¿Estás seguro de eliminar este usuario? Esta acción no se puede deshacer.")) return;

        const promise = axios.delete(`/api/admin/users/${id}`);
        toast.promise(promise, {
            loading: 'Eliminando usuario...',
            success: 'Usuario eliminado correctamente',
            error: (e) => e.response?.data?.error || 'Error al eliminar usuario'
        });
        // También tras un error: si tenía historia, se le quitó el acceso
        promise.catch(() => { }).finally(fetchUsers);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            if (editingUser) {
                await axios.put(`/api/admin/users/${editingUser.id}`, formData);
                toast.success("Usuario actualizado");
            } else {
                const { data } = await axios.post("/api/admin/users", formData);
                toast.success("Usuario creado correctamente");
                if (data.needsSchedule) {
                    toast.warning("Falta su horario. Sin él, nadie puede pedirle citas.");
                    setScheduleOf(data);
                }
            }
            setIsModalOpen(false);
            fetchUsers();
        } catch (error: any) {
            toast.error(error.response?.data?.error || "Error al procesar solicitud");
        } finally {
            setSubmitting(false);
        }
    };

    const handleBookingSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingUser) return;
        setSubmitting(true);
        try {
            // Sent as a naive "YYYY-MM-DDTHH:mm:00" string (no offset) — the API
            // interprets it as clinic-local (America/Bogota) wall-clock time.
            // Do NOT convert with `new Date(...).toISOString()` here: that would
            // interpret the string in *this browser's* local timezone instead,
            // which silently mismatches the server's interpretation for anyone
            // not set to America/Bogota.
            await axios.post("/api/admin/appointments", {
                patientId: editingUser.profile?.id,
                psychologistId: bookingData.psychologistId,
                startTime: `${bookingData.date}T${bookingData.time}:00`,
                type: bookingData.type,
                notes: bookingData.notes
            });
            toast.success("Cita agendada correctamente");
            setIsBookingModalOpen(false);
        } catch (error: any) {
            toast.error(error.response?.data?.error || "Error al agendar cita");
        } finally {
            setSubmitting(false);
        }
    };

    const handleTherapySubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingUser) return;
        setSubmitting(true);
        try {
            await axios.post("/api/admin/therapy", {
                patientId: editingUser.profile?.id,
                amount: therapyData.amount,
                notes: therapyData.notes
            });
            toast.success("Saldo actualizado");
            setIsTherapyModalOpen(false);
            setTherapyData({ amount: 1, notes: "" });
            fetchUsers();
        } catch (error: any) {
            toast.error(error.response?.data?.error || "Error al actualizar terapias");
        } finally {
            setSubmitting(false);
        }
    };

    const handleHistoryOpen = async (patientId: string) => {
        setIsHistoryModalOpen(true);
        setLoadingHistory(true);
        setHistoryData([]);
        try {
            const response = await axios.get(`/api/admin/therapy/history/${patientId}`);
            setHistoryData(response.data);
        } catch (error) {
            toast.error("Error al cargar historial");
        } finally {
            setLoadingHistory(false);
        }
    };

    const filteredUsers = users.filter((u) => {
        const matchesSearch = matches(searchTerm, u.name, u.email, u.profile?.phone, u.profile?.documentNumber);
        const matchesRole = roleFilter === "ALL" || u.role === roleFilter;
        return matchesSearch && matchesRole;
    });

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h2 className="text-3xl font-light text-gray-800">Gestión de Usuarios</h2>
                    <p className="text-gray-600 mt-1">Administra el acceso y roles de todos los miembros del centro.</p>
                </div>
                <button
                    onClick={() => handleOpenModal()}
                    className="bg-secondary text-primary-dark px-6 py-3 rounded-2xl flex items-center gap-2 hover:bg-secondary-light transition-all shadow-md font-bold"
                >
                    <UserPlus size={20} /> Crear Usuario
                </button>
            </div>

            <div className="bg-white p-4 md:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-6">
                {/* Filters */}
                <div className="flex flex-col md:flex-row gap-4">
                    <div className="relative flex-1">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600 w-5 h-5" />
                        <input
                            type="text"
                            placeholder="Buscar por nombre, correo, teléfono o cédula"
                            aria-label="Buscar usuarios"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-12 pr-4 py-4 bg-gray-50 border border-transparent rounded-2xl text-gray-900 focus:bg-white focus:border-primary/20 outline-none transition-all"
                        />
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {["ALL", "PSYCHOLOGIST", "PATIENT", "ADMIN"].map((r) => (
                            <button
                                key={r}
                                onClick={() => setRoleFilter(r)}
                                aria-pressed={roleFilter === r}
                                className={`min-h-11 px-4 py-2 rounded-xl text-sm font-bold transition-all ${roleFilter === r ? "bg-primary text-white" : "bg-gray-50 text-gray-700 hover:bg-gray-100"
                                    }`}
                            >
                                {r === "ALL" ? "Todos" : r === "PSYCHOLOGIST" ? `${proLabel}s` : r === "PATIENT" ? "Pacientes" : "Admins"}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="overflow-x-auto">
                    {loading ? (
                        <div className="w-full">
                            <div className="hidden md:block"><TableSkeleton /></div>
                            <div className="md:hidden block"><CardSkeleton /></div>
                        </div>
                    ) : (
                        <>
                            <table className="w-full text-left hidden md:table">
                                <thead>
                                    <tr className="border-b border-gray-50">
                                        <th className="px-6 py-4 font-medium text-gray-600 text-xs uppercase">Usuario</th>
                                        <th className="px-6 py-4 font-medium text-gray-600 text-xs uppercase">Rol</th>
                                        <th className="px-6 py-4 font-medium text-gray-600 text-xs uppercase">Detalles</th>
                                        <th className="px-6 py-4 font-medium text-gray-600 text-xs uppercase text-right">Acciones</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-50">
                                    {filteredUsers.map((user) => (
                                        <tr key={user.id} className="hover:bg-gray-50/50 transition-colors group">
                                            <td className="px-6 py-5">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center text-primary font-bold">
                                                        {user.name?.charAt(0) || "U"}
                                                    </div>
                                                    <div>
                                                        <p className="font-semibold text-gray-800">{user.name}</p>
                                                        <p className="text-xs text-gray-600 flex items-center gap-1"><Mail size={12} className="shrink-0" /> <span className="break-all">{user.email || `A cargo de ${user.guardianName ?? "otra persona"}`}</span></p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-6 py-5">
                                                <div className="flex flex-wrap gap-1.5">
                                                    <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${user.role === 'ADMIN' ? 'bg-primary text-white' :
                                                        user.role === 'PSYCHOLOGIST' ? 'bg-secondary/10 text-secondary-dark' : 'bg-tertiary/10 text-tertiary'
                                                        }`}>
                                                        {roleLabel(user.role)}
                                                    </span>
                                                    {!user.portalAccess && !user.guardianId && (
                                                        <span className="px-3 py-1 rounded-full text-xs font-bold uppercase bg-gray-100 text-gray-600" title="Este usuario no puede iniciar sesión (plan sin acceso al portal)">
                                                            Sin portal
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-6 py-5">
                                                <div className="text-xs text-gray-600 space-y-1">
                                                    {user.profile?.phone && <p className="flex items-center gap-1"><Phone size={12} /> {user.profile.phone}</p>}
                                                    {user.role === "PATIENT" && user.profile?.therapyInventory && (
                                                        <p className="text-primary font-bold">{sessionsLabel}: {user.profile.therapyInventory.remaining}</p>
                                                    )}
                                                    {user.role === "PATIENT" && user.profile?.assignedPsychologists && user.profile.assignedPsychologists.length > 0 && (
                                                        <p className="text-xs italic">Asignado a: {user.profile.assignedPsychologists.map(a => a.psychologist.user.name).join(", ")}</p>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-6 py-5 text-right">
                                                <div className="flex flex-wrap justify-end gap-1 ml-auto max-w-72">
                                                    {user.role === "PATIENT" && (
                                                        <>
                                                            <button
                                                                onClick={() => {
                                                                    setEditingUser(user);
                                                                    setBookingData(prev => ({
                                                                        ...prev,
                                                                        psychologistId: user.profile?.assignedPsychologists?.[0]?.psychologistId || ""
                                                                    }));
                                                                    setIsBookingModalOpen(true);
                                                                    setIsHistoryModalOpen(false);
                                                                }}
                                                                className="min-w-11 min-h-11 flex items-center justify-center rounded-xl border border-gray-200 text-gray-700 hover:border-primary hover:text-primary"
                                                                aria-label="Agendar Cita"
                                                                title="Agendar Cita"
                                                            >
                                                                <CalendarCheck size={18} />
                                                            </button>
                                                            <button
                                                                onClick={() => {
                                                                    setEditingUser(user);
                                                                    handleHistoryOpen(user.profile?.id!);
                                                                }}
                                                                className="min-w-11 min-h-11 flex items-center justify-center rounded-xl border border-gray-200 text-gray-700 hover:border-primary hover:text-primary"
                                                                aria-label="Ver Historial"
                                                                title="Ver Historial"
                                                            >
                                                                <CalendarIcon size={18} />
                                                            </button>
                                                            <button
                                                                onClick={() => {
                                                                    setEditingUser(user);
                                                                    setIsTherapyModalOpen(true);
                                                                }}
                                                                className="min-w-11 min-h-11 flex items-center justify-center rounded-xl border border-gray-200 text-gray-700 hover:border-primary hover:text-primary"
                                                                aria-label={`Gestionar ${sessionsLabel}`}
                                                                title={`Gestionar ${sessionsLabel}`}
                                                            >
                                                                <Activity size={18} />
                                                            </button>
                                                            <Link
                                                                href={`/dashboard/admin/patients/${user.profile?.id}`}
                                                                className="min-w-11 min-h-11 flex items-center justify-center rounded-xl border border-gray-200 text-gray-700 hover:border-primary hover:text-primary"
                                                                aria-label="Ficha del paciente"
                                                                title="Ficha del paciente"
                                                            >
                                                                <StickyNote size={18} />
                                                            </Link>
                                                        </>
                                                    )}
                                                    {user.role === "PSYCHOLOGIST" && <button onClick={() => setScheduleOf(user)} className={`min-h-11 px-3 rounded-xl border text-sm font-semibold ${user.hasSchedule ? "border-gray-200 text-gray-800" : "border-amber-600 text-amber-900"}`}>{user.hasSchedule ? "Horario" : "Poner horario"}</button>}
                                                    <button
                                                        onClick={() => handleOpenModal(user)}
                                                        className="min-w-11 min-h-11 flex items-center justify-center rounded-xl border border-gray-200 text-gray-700 hover:border-primary hover:text-primary"
                                                        aria-label="Editar"
                                                        title="Editar"
                                                    >
                                                        <Edit2 size={18} />
                                                    </button>
                                                    <button
                                                        onClick={() => handleDelete(user.id)}
                                                        className="min-w-11 min-h-11 flex items-center justify-center rounded-xl border border-gray-200 text-gray-700 hover:border-primary hover:text-primary"
                                                        aria-label="Eliminar"
                                                        title="Eliminar"
                                                    >
                                                        <Trash2 size={18} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            {/* Mobile Cards View */}
                            <div className="md:hidden space-y-4">
                                {filteredUsers.map((user) => (
                                    <div key={user.id} className="bg-gray-50/50 p-4 rounded-3xl border border-gray-100 flex flex-col gap-4 min-w-0">
                                        <div className="flex items-center gap-3">
                                            <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center text-primary font-bold text-lg">
                                                {user.name?.charAt(0) || "U"}
                                            </div>
                                            <div>
                                                <p className="font-semibold text-gray-800 text-lg">{user.name}</p>
                                                <p className="text-xs text-gray-600 flex items-center gap-1"><Mail size={12} className="shrink-0" /> <span className="break-all">{user.email || `A cargo de ${user.guardianName ?? "otra persona"}`}</span></p>
                                            </div>
                                        </div>
                                        <div className="flex justify-between items-center text-sm border-b border-gray-100 pb-4">
                                            <div className="flex flex-wrap gap-1.5">
                                                <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${user.role === 'ADMIN' ? 'bg-primary text-white' :
                                                    user.role === 'PSYCHOLOGIST' ? 'bg-secondary/10 text-secondary-dark' : 'bg-tertiary/10 text-tertiary'
                                                    }`}>
                                                    {roleLabel(user.role)}
                                                </span>
                                                {!user.portalAccess && !user.guardianId && (
                                                    <span className="px-3 py-1 rounded-full text-xs font-bold uppercase bg-gray-100 text-gray-600">
                                                        Sin portal
                                                    </span>
                                                )}
                                            </div>
                                            {user.profile?.phone && <span className="flex items-center gap-1 text-gray-600 text-xs"><Phone size={12} /> {user.profile.phone}</span>}
                                        </div>

                                        {user.role === "PATIENT" && user.profile?.therapyInventory && (
                                            <div className="flex justify-between items-center bg-white p-3 rounded-2xl border border-gray-100">
                                                <span className="text-xs font-bold text-gray-600 uppercase">{sessionsLabel}</span>
                                                <span className="text-primary font-bold">{user.profile.therapyInventory.remaining} Saldo</span>
                                            </div>
                                        )}

                                        <div className="flex flex-wrap justify-end gap-2 pt-2">
                                            {user.role === "PATIENT" && (
                                                <>
                                                    <button onClick={() => { setEditingUser(user); setBookingData(prev => ({ ...prev, psychologistId: user.profile?.assignedPsychologists?.[0]?.psychologistId || "" })); setIsBookingModalOpen(true); setIsHistoryModalOpen(false); }} className="bg-white border border-gray-100 shadow-sm text-gray-700 hover:text-green-800 transition-colors p-3 rounded-xl" aria-label="Agendar" title="Agendar"><CalendarCheck size={18} /></button>
                                                    <button onClick={() => { setEditingUser(user); handleHistoryOpen(user.profile?.id!); }} className="bg-white border border-gray-100 shadow-sm text-gray-700 hover:text-primary transition-colors p-3 rounded-xl" aria-label="Historial" title="Historial"><CalendarIcon size={18} /></button>
                                                    <button onClick={() => { setEditingUser(user); setIsTherapyModalOpen(true); }} className="bg-white border border-gray-100 shadow-sm text-gray-700 hover:text-secondary transition-colors p-3 rounded-xl" aria-label={sessionsLabel} title={sessionsLabel}><Activity size={18} /></button>
                                                    <Link href={`/dashboard/admin/patients/${user.profile?.id}`} className="bg-white border border-gray-100 shadow-sm text-gray-700 hover:text-primary transition-colors p-3 rounded-xl" aria-label="Ficha del paciente" title="Ficha del paciente"><StickyNote size={18} /></Link>
                                                </>
                                            )}
                                            {user.role === "PSYCHOLOGIST" && <button onClick={() => setScheduleOf(user)} className={`min-h-11 px-3 rounded-xl border bg-white text-sm font-semibold ${user.hasSchedule ? "border-gray-200 text-gray-800" : "border-amber-600 text-amber-900"}`}>{user.hasSchedule ? "Horario" : "Poner horario"}</button>}
                                            <button onClick={() => handleOpenModal(user)} className="bg-white border border-gray-100 shadow-sm text-gray-700 hover:text-primary transition-colors p-3 rounded-xl" aria-label="Editar" title="Editar"><Edit2 size={18} /></button>
                                            <button onClick={() => handleDelete(user.id)} className="bg-white border text-red-700 hover:bg-red-50 hover:text-red-600 transition-colors p-3 rounded-xl" aria-label="Eliminar" title="Eliminar"><Trash2 size={18} /></button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                    {!loading && filteredUsers.length === 0 && (
                        <div className="mt-8">
                            <EmptyState
                                title="No se encontraron usuarios"
                                description="No hay resultados que coincidan con la búsqueda o el filtro de rol aplicado."
                                icon={UsersIcon}
                            />
                        </div>
                    )}
                </div>
            </div>

            {/* History Modal */}
            {
                isHistoryModalOpen && editingUser && (
                    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[110] flex items-center justify-end">
                        <div className="bg-white w-full min-w-0 max-w-md h-full shadow-2xl animate-in slide-in-from-right duration-300 flex flex-col">
                            <div className="p-5 md:p-8 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                                <div>
                                    <h3 className="text-xl font-bold text-gray-800">Historial de {sessionsLabel}</h3>
                                    <p className="text-xs text-gray-600">{editingUser.name}</p>
                                </div>
                                <button type="button" aria-label="Cerrar" onClick={() => setIsHistoryModalOpen(false)} className="min-w-11 min-h-11 flex items-center justify-center text-gray-700">
                                    <X size={24} />
                                </button>
                            </div>
                            <div className="flex-1 overflow-y-auto p-8 space-y-6">
                                {loadingHistory ? (
                                    <div className="flex justify-center py-20">
                                        <Loader2 className="animate-spin text-primary" size={40} />
                                    </div>
                                ) : historyData.length === 0 ? (
                                    <p className="text-center text-gray-600 py-20">No hay transacciones registradas.</p>
                                ) : (
                                    <div className="space-y-4">
                                        {historyData.map((t: any) => (
                                            <div key={t.id} className="p-4 bg-gray-50 rounded-2xl border border-gray-100 flex gap-4">
                                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm ${t.amount > 0 ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-600'
                                                    }`}>
                                                    {t.amount > 0 ? `+${t.amount}` : t.amount}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-bold text-gray-800 uppercase tracking-tight">{({ PURCHASE: "Recarga", SESSION_COMPLETED: "Cita agendada", ADMIN_ADJUSTMENT: "Corrección", REFUND: "Devolución" } as Record<string, string>)[t.type] ?? t.type}</p>
                                                    <p className="text-xs text-gray-600">{new Date(t.createdAt).toLocaleDateString('es-CO', { timeZone: "America/Bogota", day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                                                    {t.notes && <p className="text-xs text-gray-600 mt-1 italic">"{t.notes}"</p>}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Modal */}
            {
                isModalOpen && (
                    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
                        <div role="dialog" aria-modal="true" className="bg-white rounded-3xl w-full min-w-0 max-w-lg overflow-hidden shadow-2xl animate-in zoom-in duration-300">
                            <div className="p-5 md:p-8 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                                <h3 className="text-xl font-bold text-gray-800">
                                    {editingUser ? "Editar Usuario" : "Crear Nuevo Usuario"}
                                </h3>
                                <button type="button" aria-label="Cerrar" onClick={() => setIsModalOpen(false)} className="min-w-11 min-h-11 flex items-center justify-center text-gray-700">
                                    <X size={24} />
                                </button>
                            </div>
                            <form onSubmit={handleSubmit} className="p-5 md:p-8 space-y-6 max-h-[70vh] overflow-y-auto">
                                <div className="space-y-4">
                                    <div>
                                        <label className="text-xs font-bold text-gray-600 uppercase tracking-wider block mb-2">Nombre Completo</label>
                                        <input
                                            required
                                            type="text"
                                            className="w-full bg-gray-50 border border-transparent rounded-2xl text-gray-900 px-6 py-4 focus:bg-white focus:border-primary/20 outline-none transition-all"
                                            value={formData.name}
                                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                        />
                                    </div>
                                    {formData.role === "PATIENT" && !editingUser && users.some((u) => u.role === "PATIENT" && u.portalAccess && !u.guardianId) && (
                                        <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider">¿Quién maneja sus citas?
                                            <select value={formData.guardianId} onChange={(e) => setFormData({ ...formData, guardianId: e.target.value })} className="mt-2 w-full bg-gray-50 rounded-2xl text-gray-900 px-6 py-4 text-base font-normal normal-case tracking-normal">
                                                <option value="">Él o ella, con su propio correo</option>
                                                {users.filter((u) => u.role === "PATIENT" && u.portalAccess && !u.guardianId).map((u) => <option key={u.id} value={u.id}>{u.name} (acudiente)</option>)}
                                            </select>
                                        </label>
                                    )}
                                    {editingUser?.guardianId && <p className="text-sm text-gray-700">Sus citas las maneja {editingUser.guardianName}.</p>}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className={formData.guardianId ? "hidden" : ""}>
                                            <label className="text-xs font-bold text-gray-600 uppercase tracking-wider block mb-2">Correo</label>
                                            <input
                                                required={!formData.guardianId}
                                                type="email"
                                                className="w-full bg-gray-50 border border-transparent rounded-2xl text-gray-900 px-6 py-4 focus:bg-white focus:border-primary/20 outline-none transition-all"
                                                value={formData.email}
                                                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-bold text-gray-600 uppercase tracking-wider block mb-2">Teléfono</label>
                                            <input
                                                type="text"
                                                className="w-full bg-gray-50 border border-transparent rounded-2xl text-gray-900 px-6 py-4 focus:bg-white focus:border-primary/20 outline-none transition-all"
                                                value={formData.phone}
                                                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                            />
                                        </div>
                                    </div>
                                    {!editingUser && !formData.guardianId && (formData.role === "ADMIN" || hasPortalAccessModule) && (
                                        <div>
                                            <label className="text-xs font-bold text-gray-600 uppercase tracking-wider block mb-2">Contraseña</label>
                                            <input
                                                required={!editingUser}
                                                type="password"
                                                className="w-full bg-gray-50 border border-transparent rounded-2xl text-gray-900 px-6 py-4 focus:bg-white focus:border-primary/20 outline-none transition-all"
                                                placeholder="••••••••"
                                                value={formData.password}
                                                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                                            />
                                        </div>
                                    )}
                                    {!editingUser && !formData.guardianId && formData.role !== "ADMIN" && !hasPortalAccessModule && (
                                        <div className="flex items-start gap-3 p-4 bg-secondary/10 border border-secondary/20 rounded-2xl">
                                            <ShieldCheck size={18} className="text-secondary-dark shrink-0 mt-0.5" />
                                            <p className="text-xs text-gray-600">
                                                Tu plan actual no incluye acceso al portal para {formData.role === "PATIENT" ? "pacientes" : `${proLabel.toLowerCase()}s`}.
                                                Este registro se creará solo para uso interno (notas, organización); no podrá iniciar sesión.
                                            </p>
                                        </div>
                                    )}
                                    <div>
                                        <label className="text-xs font-bold text-gray-600 uppercase tracking-wider block mb-2">Rol</label>
                                        <select
                                            className="w-full bg-gray-50 border border-transparent rounded-2xl text-gray-900 px-6 py-4 focus:bg-white focus:border-primary/20 outline-none transition-all appearance-none"
                                            value={formData.role}
                                            onChange={(e) => setFormData({ ...formData, role: e.target.value as any, guardianId: "" })}
                                        >
                                            <option value="PATIENT">Paciente</option>
                                            <option value="PSYCHOLOGIST">{proLabel}</option>
                                            <option value="ADMIN">Administrador</option>
                                        </select>
                                    </div>

                                    {formData.role === "PATIENT" && (
                                        <div>
                                            <label className="text-xs font-bold text-gray-600 uppercase tracking-wider block mb-2">Asignar {proLabel}s (Máx 2)</label>
                                            <div className="space-y-2 max-h-40 overflow-y-auto p-4 bg-gray-50 rounded-2xl border border-gray-100">
                                                {psychologists.map(p => (
                                                    <label key={p.id} className="flex items-center gap-3 p-2 hover:bg-white rounded-lg transition-colors cursor-pointer group">
                                                        <input
                                                            type="checkbox"
                                                            className="size-5 rounded-md border-gray-300 text-primary focus:ring-primary accent-primary"
                                                            checked={formData.psychologistIds.includes(p.profile?.id || "")}
                                                            onChange={(e) => {
                                                                const profileId = p.profile?.id;
                                                                if (!profileId) return;

                                                                const ids = e.target.checked
                                                                    ? [...formData.psychologistIds, profileId].slice(0, 2)
                                                                    : formData.psychologistIds.filter(id => id !== profileId);
                                                                setFormData({ ...formData, psychologistIds: ids });
                                                            }}
                                                        />
                                                        <span className="text-sm text-gray-700 group-hover:text-primary font-medium">{p.name || p.email}</span>
                                                    </label>
                                                ))}
                                                {psychologists.length === 0 && <p className="text-xs text-gray-600">No hay {proLabel.toLowerCase()}s registrados</p>}
                                            </div>
                                        </div>
                                    )}
                                </div>
                                <div className="pt-6">
                                    <button
                                        disabled={submitting}
                                        type="submit"
                                        className="w-full bg-primary text-white py-5 rounded-2xl font-bold hover:bg-primary-dark transition-all shadow-xl disabled:opacity-50 flex items-center justify-center gap-2"
                                    >
                                        {submitting && <Loader2 className="animate-spin" size={20} />}
                                        {editingUser ? "Guardar Cambios" : "Crear Usuario"}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )
            }

            {scheduleOf && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-3">
                    <div role="dialog" aria-modal="true" aria-label={`Horario de ${scheduleOf.name}`} className="bg-gray-50 rounded-3xl w-full min-w-0 max-w-2xl max-h-[92dvh] overflow-y-auto p-4 md:p-6 space-y-4">
                        <div className="flex items-center gap-3"><h3 className="grow text-xl font-bold text-gray-900">Horario de {scheduleOf.name}</h3><button type="button" aria-label="Cerrar" onClick={() => setScheduleOf(null)} className="min-w-11 min-h-11 flex items-center justify-center text-gray-700"><X size={24} /></button></div>
                        {scheduleOf.profile && <ScheduleEditor professionalId={scheduleOf.profile.id} onSaved={() => { fetchUsers(); setScheduleOf(null); }} />}
                    </div>
                </div>
            )}

            {/* Therapy Modal */}
            {
                isTherapyModalOpen && editingUser && (
                    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
                        <div role="dialog" aria-modal="true" className="bg-white rounded-3xl w-full min-w-0 max-w-md overflow-hidden shadow-2xl animate-in zoom-in duration-300">
                            <div className="p-5 md:p-8 border-b border-gray-100 flex justify-between items-center bg-secondary/5">
                                <div>
                                    <h3 className="text-xl font-bold text-gray-800">Gestionar {sessionsLabel}</h3>
                                    <p className="text-xs text-gray-600">{editingUser.name}</p>
                                </div>
                                <button type="button" aria-label="Cerrar" onClick={() => setIsTherapyModalOpen(false)} className="min-w-11 min-h-11 flex items-center justify-center text-gray-700">
                                    <X size={24} />
                                </button>
                            </div>
                            <form onSubmit={handleTherapySubmit} className="p-8 space-y-6">
                                <div className="bg-primary/5 p-4 rounded-2xl border border-primary/10 flex justify-between items-center">
                                    <span className="text-sm font-medium text-gray-600">Saldo Actual:</span>
                                    <span className="text-2xl font-bold text-primary">{editingUser.profile?.therapyInventory?.remaining || 0}</span>
                                </div>

                                <div>
                                    <label className="text-xs font-bold text-gray-600 uppercase tracking-wider block mb-2">Cantidad (usa un número negativo para quitar)</label>
                                    <input
                                        required
                                        type="number"
                                        aria-label="Cantidad de sesiones"
                                        min={-(editingUser.profile?.therapyInventory?.remaining || 0)}
                                        className="w-full bg-gray-50 border border-transparent rounded-2xl text-gray-900 px-6 py-4 focus:bg-white focus:border-primary/20 outline-none transition-all text-xl font-bold text-center"
                                        value={Number.isNaN(therapyData.amount) ? "" : therapyData.amount}
                                        onChange={(e) => setTherapyData({ ...therapyData, amount: parseInt(e.target.value) })}
                                    />
                                </div>

                                <div>
                                    <label className="text-xs font-bold text-gray-600 uppercase tracking-wider block mb-2">Notas / Concepto</label>
                                    <textarea
                                        className="w-full bg-gray-50 border border-transparent rounded-2xl text-gray-900 px-6 py-4 focus:bg-white focus:border-primary/20 outline-none transition-all min-h-[100px] resize-none"
                                        placeholder="Ej: Compra de paquete 10 sesiones"
                                        value={therapyData.notes}
                                        onChange={(e) => setTherapyData({ ...therapyData, notes: e.target.value })}
                                    />
                                </div>

                                <button
                                    disabled={submitting || !therapyData.amount}
                                    type="submit"
                                    className="w-full bg-secondary text-primary-dark py-5 rounded-2xl font-bold hover:bg-secondary-light transition-all shadow-xl disabled:opacity-50 flex items-center justify-center gap-2"
                                >
                                    {submitting && <Loader2 className="animate-spin" size={20} />}
                                    {therapyData.amount < 0 ? `Quitar ${-therapyData.amount}` : "Sumar sesiones"}
                                </button>
                            </form>
                        </div>
                    </div>
                )
            }
            {/* Booking Modal */}
            {
                isBookingModalOpen && editingUser && (
                    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
                        <div role="dialog" aria-modal="true" className="bg-white rounded-3xl w-full min-w-0 max-w-md overflow-hidden shadow-2xl animate-in zoom-in duration-300">
                            <div className="p-5 md:p-8 border-b border-gray-100 flex justify-between items-center bg-green-50/30">
                                <div>
                                    <h3 className="text-xl font-bold text-gray-800">Agendar Cita Directa</h3>
                                    <p className="text-xs text-gray-600">{editingUser.name}</p>
                                </div>
                                <button type="button" aria-label="Cerrar" onClick={() => setIsBookingModalOpen(false)} className="min-w-11 min-h-11 flex items-center justify-center text-gray-700">
                                    <X size={24} />
                                </button>
                            </div>
                            <form onSubmit={handleBookingSubmit} className="p-8 space-y-4">
                                <div>
                                    <label className="text-xs font-bold text-gray-600 uppercase tracking-wider block mb-2">Seleccionar {proLabel}</label>
                                    <select
                                        required
                                        className="w-full bg-gray-50 border border-transparent rounded-2xl text-gray-900 px-6 py-4 focus:bg-white focus:border-primary/20 outline-none transition-all appearance-none"
                                        value={bookingData.psychologistId}
                                        onChange={(e) => setBookingData({ ...bookingData, psychologistId: e.target.value })}
                                    >
                                        <option value="">Seleccione un profesional...</option>
                                        {psychologists.map(p => (
                                            <option key={p.id} value={p.profile?.id}>{p.name}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-xs font-bold text-gray-600 uppercase tracking-wider block mb-2">Fecha</label>
                                        <input
                                            required
                                            type="date"
                                            min={getMinDate()}
                                            max={getMaxDate()}
                                            className="w-full bg-gray-50 border border-transparent rounded-2xl text-gray-900 px-4 py-4 focus:bg-white focus:border-primary/20 outline-none transition-all"
                                            value={bookingData.date}
                                            onChange={(e) => setBookingData({ ...bookingData, date: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs font-bold text-gray-600 uppercase tracking-wider block mb-2">Hora</label>
                                        {loadingSlots ? (
                                            <div className="flex items-center justify-center h-[56px] bg-gray-50 rounded-2xl">
                                                <Loader2 className="animate-spin text-primary" size={20} />
                                            </div>
                                        ) : !bookingData.psychologistId ? (
                                            <div className="flex items-center justify-center h-[56px] bg-gray-50 rounded-2xl text-xs text-gray-600">
                                                Seleccione {proLabel.toLowerCase()}
                                            </div>
                                        ) : noAvailability ? (
                                            <div className="flex items-center justify-center h-[56px] bg-red-50 rounded-2xl text-xs text-red-700">
                                                Sin disponibilidad
                                            </div>
                                        ) : (
                                            <select
                                                required
                                                className="w-full bg-gray-50 border border-transparent rounded-2xl text-gray-900 px-4 py-4 focus:bg-white focus:border-primary/20 outline-none transition-all appearance-none"
                                                value={bookingData.time}
                                                onChange={(e) => setBookingData({ ...bookingData, time: e.target.value })}
                                            >
                                                <option value="">Seleccionar...</option>
                                                {availableSlots.map(slot => (
                                                    <option key={slot} value={slot}>{formatTimeSlot(slot)}</option>
                                                ))}
                                            </select>
                                        )}
                                    </div>
                                </div>

                                <div>
                                    <label className="text-xs font-bold text-gray-600 uppercase tracking-wider block mb-2">Modalidad</label>
                                    <div className="flex gap-2">
                                        {(["VIRTUAL", "IN_PERSON"] as const).map(m => (
                                            <button
                                                key={m}
                                                type="button"
                                                onClick={() => setBookingData({ ...bookingData, type: m })}
                                                className={`flex-1 py-3 rounded-xl text-xs font-bold transition-all border ${bookingData.type === m ? 'bg-primary text-white border-primary' : 'bg-gray-50 text-gray-600 border-transparent hover:bg-gray-100'
                                                    }`}
                                            >
                                                {m === 'VIRTUAL' ? 'Virtual' : 'Presencial'}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <label className="text-xs font-bold text-gray-600 uppercase tracking-wider block mb-2">Notas Adicionales</label>
                                    <textarea
                                        className="w-full bg-gray-50 border border-transparent rounded-2xl text-gray-900 px-6 py-4 focus:bg-white focus:border-primary/20 outline-none transition-all min-h-[80px] resize-none text-sm"
                                        value={bookingData.notes}
                                        onChange={(e) => setBookingData({ ...bookingData, notes: e.target.value })}
                                    />
                                </div>

                                <button
                                    disabled={submitting}
                                    type="submit"
                                    className="w-full bg-primary text-white py-5 rounded-2xl font-bold hover:bg-primary-dark transition-all shadow-xl disabled:opacity-50 flex items-center justify-center gap-2 mt-4"
                                >
                                    {submitting && <Loader2 className="animate-spin" size={20} />}
                                    Confirmar Agendamiento
                                </button>
                            </form>
                        </div>
                    </div>
                )
            }
        </div >
    );
}

