"use client";

import { useState, useEffect } from "react";
import {
    Settings,
    Upload,
    Palette,
    Clock,
    User,
    Mail,
    Lock,
    Save,
    CheckCircle2,
    Loader2
} from "lucide-react";
import axios from "axios";
import { toast } from "sonner";
import { useBranding } from "@/components/providers/BrandingProvider";

const DAYS = [
    { id: "mon", label: "Lunes" },
    { id: "tue", label: "Martes" },
    { id: "wed", label: "Miércoles" },
    { id: "thu", label: "Jueves" },
    { id: "fri", label: "Viernes" },
    { id: "sat", label: "Sábado" },
    { id: "sun", label: "Domingo" }
];

export default function AdminSettingsPage() {
    const { refreshBranding } = useBranding();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [success, setSuccess] = useState(false);

    const [branding, setBranding] = useState({
        logoUrl: "",
        primaryColor: "#24343B",
        secondaryColor: "#EBA554",
        tertiaryColor: "#948472",
        physicalRooms: 1
    });

    const [businessHours, setBusinessHours] = useState<any>({
        mon: { open: "08:00", close: "18:00", closed: false },
        tue: { open: "08:00", close: "18:00", closed: false },
        wed: { open: "08:00", close: "18:00", closed: false },
        thu: { open: "08:00", close: "18:00", closed: false },
        fri: { open: "08:00", close: "18:00", closed: false },
        sat: { open: "09:00", close: "13:00", closed: false },
        sun: { open: "00:00", close: "00:00", closed: true }
    });

    useEffect(() => {
        const fetchData = async () => {
            try {
                const response = await axios.get("/api/admin/settings");
                const data = response.data;
                setBranding({
                    logoUrl: data.logoUrl || "",
                    primaryColor: data.primaryColor || "#24343B",
                    secondaryColor: data.secondaryColor || "#EBA554",
                    tertiaryColor: data.tertiaryColor || "#948472",
                    physicalRooms: data.physicalRooms || 1
                });
                if (data.businessHours) {
                    setBusinessHours(data.businessHours);
                }
            } catch (error) {
                console.error("Error fetching settings:", error);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    const handleSaveSettings = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await axios.put("/api/admin/settings", {
                ...branding,
                businessHours
            });

            setSuccess(true);
            setTimeout(() => setSuccess(false), 3000);
            await refreshBranding();
            toast.success("Configuración guardada correctamente");
        } catch (error) {
            toast.error((error as any).response?.data?.error || "Error al guardar configuración");
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center py-40">
                <Loader2 className="animate-spin text-primary" size={48} />
            </div>
        );
    }

    return (
        <div className="max-w-6xl space-y-10 animate-in fade-in duration-500 pb-20">
            <div className="flex flex-wrap gap-4 justify-between items-end border-b border-gray-50 pb-8">
                <div>
                    <h2 className="text-3xl font-light text-gray-800">Configuración del Centro</h2>
                    <p className="text-gray-600 mt-1">Personaliza la identidad visual y horarios de operación de tu HealthSaaS.</p>
                </div>
                <div className="flex items-center gap-4">
                    {success && (
                        <div className="flex items-center gap-2 text-green-800 text-sm font-bold animate-in fade-in slide-in-from-right-2">
                            <CheckCircle2 size={18} /> Cambios aplicados
                        </div>
                    )}
                    <button
                        onClick={handleSaveSettings}
                        disabled={saving}
                        className="bg-primary text-white px-8 py-3 rounded-2xl font-bold hover:bg-primary-dark transition-all shadow-lg flex items-center gap-2 disabled:opacity-50"
                    >
                        {saving ? <Loader2 className="animate-spin" size={20} /> : <Save size={20} />}
                        Guardar Cambios
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
                {/* Visual Identity */}
                <div className="lg:col-span-1 space-y-8">
                    <div className="bg-white p-5 md:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-6">
                        <div className="flex items-center gap-3 text-primary mb-2">
                            <Palette size={20} />
                            <h3 className="font-bold uppercase text-xs tracking-widest">Identidad Visual</h3>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <label className="text-xs font-semibold text-gray-600 block mb-2 uppercase">URL del Logo</label>
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        className="flex-1 min-w-0 bg-gray-50 border border-transparent rounded-xl px-4 py-3 focus:bg-white focus:border-primary/20 outline-none text-sm transition-all"
                                        aria-label="Dirección del logo"
                                        placeholder="https://..."
                                        value={branding.logoUrl}
                                        onChange={(e) => setBranding({ ...branding, logoUrl: e.target.value })}
                                    />
                                    <div className="w-12 h-12 bg-gray-100 rounded-xl flex items-center justify-center overflow-hidden border border-gray-50">
                                        {branding.logoUrl ? <img src={branding.logoUrl} alt="Logo Preview" className="max-w-full max-h-full object-contain" /> : <Upload size={16} className="text-gray-600" />}
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-4">
                                <div>
                                    <label className="text-xs font-semibold text-gray-600 block mb-2 uppercase">Color Primario</label>
                                    <div className="flex items-center gap-3">
                                        <input
                                            type="color"
                                            aria-label="Color"
                                            className="w-10 h-10 rounded-lg cursor-pointer border-none bg-transparent"
                                            value={branding.primaryColor}
                                            onChange={(e) => setBranding({ ...branding, primaryColor: e.target.value })}
                                        />
                                        <span className="text-sm font-mono text-gray-600">{branding.primaryColor}</span>
                                    </div>
                                </div>
                                <div>
                                    <label className="text-xs font-semibold text-gray-600 block mb-2 uppercase">Color Secundario</label>
                                    <div className="flex items-center gap-3">
                                        <input
                                            type="color"
                                            aria-label="Color"
                                            className="w-10 h-10 rounded-lg cursor-pointer border-none bg-transparent"
                                            value={branding.secondaryColor}
                                            onChange={(e) => setBranding({ ...branding, secondaryColor: e.target.value })}
                                        />
                                        <span className="text-sm font-mono text-gray-600">{branding.secondaryColor}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="pt-4 border-t border-gray-100/50">
                                <label className="text-xs font-semibold text-gray-600 block mb-2 uppercase">Consultorios Físicos</label>
                                <input
                                    type="number"
                                    aria-label="Consultorios físicos"
                                    min="1"
                                    className="w-full bg-gray-50 border border-transparent rounded-xl px-4 py-3 focus:bg-white focus:border-primary/20 outline-none text-sm transition-all"
                                    value={branding.physicalRooms || ""}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setBranding({ ...branding, physicalRooms: val === "" ? 0 : parseInt(val) });
                                    }}
                                />
                                <p className="text-xs text-gray-600 mt-2 italic">Cuántas citas presenciales caben a la misma hora.</p>
                            </div>
                        </div>
                    </div>

                    <div className="bg-[#1a2b3b] p-5 md:p-8 rounded-3xl text-white space-y-4 shadow-xl">
                        <h4 className="font-light text-secondary-light">Colores</h4>
                        <p className="text-sm text-white/80 leading-relaxed">Si eliges un color muy claro, lo oscurecemos en los botones para que el texto se lea.</p>
                    </div>
                </div>

                {/* Business Hours */}
                <div className="lg:col-span-2 space-y-8">
                    <div className="bg-white p-5 md:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-8">
                        <div className="flex items-center gap-3 text-primary mb-2">
                            <Clock size={20} />
                            <h3 className="font-bold uppercase text-xs tracking-widest">Horario del centro</h3>
                        </div>

                        <p className="text-sm text-gray-700">Los profesionales que crees desde ahora empiezan con este horario. Después puedes cambiar el de cada uno en Gestionar Usuarios.</p>
                        <div className="space-y-4">
                            {DAYS.map((day) => (
                                <div key={day.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 bg-gray-50 rounded-2xl">
                                    <div className="w-24">
                                        <p className="font-bold text-gray-700">{day.label}</p>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                                        <div className="flex items-center gap-2">
                                            <input
                                                disabled={businessHours[day.id]?.closed}
                                                type="time"
                                                aria-label={`${day.label}, hora`}
                                                className="bg-white border-none rounded-lg px-2 min-h-11 text-sm text-gray-900 border border-gray-300 focus:ring-1 focus:ring-primary disabled:opacity-30"
                                                value={businessHours[day.id]?.open}
                                                onChange={(e) => setBusinessHours({
                                                    ...businessHours,
                                                    [day.id]: { ...businessHours[day.id], open: e.target.value }
                                                })}
                                            />
                                            <span className="text-gray-600 text-xs">A</span>
                                            <input
                                                disabled={businessHours[day.id]?.closed}
                                                type="time"
                                                aria-label={`${day.label}, hora`}
                                                className="bg-white border-none rounded-lg px-2 min-h-11 text-sm text-gray-900 border border-gray-300 focus:ring-1 focus:ring-primary disabled:opacity-30"
                                                value={businessHours[day.id]?.close}
                                                onChange={(e) => setBusinessHours({
                                                    ...businessHours,
                                                    [day.id]: { ...businessHours[day.id], close: e.target.value }
                                                })}
                                            />
                                        </div>
                                        <label className="min-h-11 flex items-center gap-2 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                className="size-5 rounded border-gray-300 text-primary accent-primary"
                                                checked={businessHours[day.id]?.closed}
                                                onChange={(e) => setBusinessHours({
                                                    ...businessHours,
                                                    [day.id]: { ...businessHours[day.id], closed: e.target.checked }
                                                })}
                                            />
                                            <span className="text-xs font-bold text-gray-600 uppercase">Cerrado</span>
                                        </label>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                </div>
            </div>
        </div>
    );
}

