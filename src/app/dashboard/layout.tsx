"use client";

import Image from "next/image";
import Link from "next/link";
import Logo from "@/components/Logo";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import {
    BarChart3,
    LayoutDashboard,
    Calendar,
    Users,
    Settings,
    LogOut,
    User as UserIcon,
    PlusCircle,
    FileText,
    Clock,
    Menu,
    X,
    Ticket,
    Building2
} from "lucide-react";
import { signOut, useSession } from "next-auth/react";
import { readable, useBranding } from "@/components/providers/BrandingProvider";
import { ThemeToggle } from "@/components/ThemeToggle";
import { clearDrafts } from "@/components/voice/useDraft";
import ChatWidget from "@/components/chat/ChatWidget";
import { specialtyLabel, professionalLabel, hasModule, PLAN_MODULES } from "@/lib/specialty";

interface SidebarItemProps {
    href: string;
    icon: any;
    label: string;
    active?: boolean;
    onClick?: () => void;
}

const SidebarItem = ({ href, icon: Icon, label, active, onClick }: SidebarItemProps) => (
    <Link
        href={href}
        onClick={onClick}
        className={`flex items-center gap-3 px-6 py-3 min-h-11 transition-all duration-200 group ${active
            ? "bg-primary/10 text-primary border-r-4 border-primary"
            : "text-gray-600 hover:bg-gray-50 hover:text-primary"
            }`}
    >
        <Icon className={`w-5 h-5 ${active ? "text-primary" : "text-gray-600 group-hover:text-primary"}`} />
        <span className="font-medium">{label}</span>
    </Link>
);

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const pathname = usePathname();
    const { data: session } = useSession();
    const { branding } = useBranding();
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const userRole = (session?.user as any)?.role;
    const companyId = (session?.user as any)?.companyId;

    // Close sidebar on route change
    useEffect(() => {
        setIsSidebarOpen(false);
    }, [pathname]);

    const menuItems = {
        SUPER_ADMIN: [
            { href: "/dashboard/super-admin", icon: LayoutDashboard, label: "Centros" },
            { href: "/dashboard/super-admin/plans", icon: Settings, label: "Planes" },
        ],
        ADMIN: [
            { href: "/dashboard/admin", icon: LayoutDashboard, label: "Vista General" },
            { href: "/dashboard/admin/agenda", icon: Calendar, label: "Agenda" },
            { href: "/dashboard/admin/users", icon: Users, label: "Gestionar Usuarios" },
            { href: "/dashboard/admin/therapy", icon: Ticket, label: "Saldos y recargas" },
            { href: "/dashboard/admin/stats", icon: BarChart3, label: "Estadísticas" },
            { href: "/dashboard/admin/settings", icon: Building2, label: "Configuración" },
            { href: "/dashboard/legal", icon: FileText, label: "Datos legales" },
            { href: "/dashboard/profile", icon: Settings, label: "Mi Perfil" },
        ],
        PSYCHOLOGIST: [
            { href: "/dashboard/psychologist", icon: LayoutDashboard, label: "Mis Citas" },
            { href: "/dashboard/psychologist/patients", icon: Users, label: "Mis Pacientes" },
            { href: "/dashboard/psychologist/waitlist", icon: Clock, label: "Lista de Espera" },
            { href: "/dashboard/psychologist/availability", icon: Calendar, label: "Mi horario" },
            { href: "/dashboard/legal", icon: FileText, label: "Datos legales" },
            { href: "/dashboard/profile", icon: Settings, label: "Mi Perfil" },
        ],
        PATIENT: [
            { href: "/dashboard/patient", icon: LayoutDashboard, label: "Mis Reservas" },
            { href: "/dashboard/patient/book", icon: PlusCircle, label: "Agendar Cita" },
            { href: "/dashboard/patient/health", icon: FileText, label: "Mi Salud" },
            { href: "/dashboard/profile", icon: Settings, label: "Mi Perfil" },
        ],
    };

    const isSuperAdmin = userRole === "SUPER_ADMIN";
    const hasChatModule = hasModule(branding.modules, PLAN_MODULES.CHAT);
    const sidebarSubtitle = isSuperAdmin ? "Panel de Plataforma" : `Centro de ${specialtyLabel(branding.specialty)}`;

    const currentMenu = menuItems[userRole as keyof typeof menuItems] || [];

    return (
        <div className="app-shell flex min-h-screen bg-[#fcfdfc] relative">
            {/* Inject Dynamic Colors if they differ from default */}
            <style jsx global>{`
                :root {
                    --color-primary: ${readable(branding.primaryColor)};
                    --color-secondary: ${branding.secondaryColor};
                    --color-tertiary: ${branding.tertiaryColor};
                }
            `}</style>

            {/* Mobile Sidebar Overlay */}
            {isSidebarOpen && (
                <div
                    className="fixed inset-0 bg-black/20 backdrop-blur-sm z-40 md:hidden"
                    onClick={() => setIsSidebarOpen(false)}
                />
            )}

            {/* Sidebar */}
            <aside className={`
                fixed md:sticky top-0 left-0 z-50
                w-72 h-screen bg-white border-r border-gray-100 
                flex flex-col shadow-sm transition-transform duration-300 ease-in-out
                ${isSidebarOpen ? "translate-x-0" : "-translate-x-full invisible md:visible md:translate-x-0"}
            `}>
                <div className="p-8 pb-4 flex items-center justify-between">
                    <Logo
                        brandName={isSuperAdmin ? "HealthSaaS" : branding.name}
                        brandSubtitle={sidebarSubtitle}
                        variant="imagotipo"
                        logoUrl={isSuperAdmin ? undefined : (branding.logoUrl ?? undefined)}
                    />
                    <button
                        className="md:hidden w-11 h-11 flex items-center justify-center text-gray-700"
                        aria-label="Cerrar el menú"
                        onClick={() => setIsSidebarOpen(false)}
                    >
                        <X size={24} />
                    </button>
                </div>

                <nav className="flex-1 mt-4 overflow-y-auto">
                    {currentMenu.map((item) => (
                        <SidebarItem
                            key={item.href}
                            href={item.href}
                            icon={item.icon}
                            label={item.label}
                            active={pathname === item.href}
                            onClick={() => setIsSidebarOpen(false)}
                        />
                    ))}
                </nav>

                <div className="p-6 border-t border-gray-50">
                    <div className="flex items-center gap-3 px-4 py-3 mb-4 bg-gray-50 rounded-2xl">
                        <div className="w-10 h-10 bg-secondary/10 rounded-full flex items-center justify-center text-secondary-dark shrink-0">
                            <UserIcon className="w-6 h-6" />
                        </div>
                        <div className="overflow-hidden">
                            <p className="text-sm font-semibold text-gray-800 truncate">{session?.user?.name || "Usuario"}</p>
                            <p className="text-xs text-gray-600 truncate capitalize">
                                {userRole === "SUPER_ADMIN" ? "Super Admin" :
                                    userRole === "ADMIN" ? "Admin" :
                                        userRole === "PSYCHOLOGIST" ? professionalLabel(branding.specialty) : "Paciente"}
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={() => { clearDrafts(); signOut({ callbackUrl: "/" }); }}
                        className="w-full flex items-center gap-3 px-6 py-3 text-gray-600 hover:text-red-700 hover:bg-red-50 rounded-xl transition-all group"
                    >
                        <LogOut className="w-5 h-5 text-gray-600 group-hover:text-red-700" />
                        <span className="font-medium">Cerrar Sesión</span>
                    </button>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 flex flex-col min-w-0">
                <header className="h-20 bg-white/80 backdrop-blur-md border-b border-gray-100 flex items-center justify-between px-6 md:px-12 sticky top-0 z-30">
                    <div className="flex items-center gap-4">
                        <button
                            className="md:hidden w-11 h-11 -ml-2 flex items-center justify-center text-gray-700 hover:bg-gray-100 rounded-xl"
                            aria-label="Abrir el menú"
                            aria-expanded={isSidebarOpen}
                            onClick={() => setIsSidebarOpen(true)}
                        >
                            <Menu size={24} />
                        </button>
                        <h1 className="text-lg md:text-xl font-light text-gray-800 truncate">
                            {userRole === "SUPER_ADMIN" ? "Panel de Plataforma" :
                                userRole === "ADMIN" ? "Panel Administrativo" :
                                    userRole === "PSYCHOLOGIST" ? `Panel de ${professionalLabel(branding.specialty)}` : "Portal de Paciente"}
                        </h1>
                    </div>
                    <ThemeToggle compact />
                </header>
                <div className="p-4 md:p-8 lg:p-10 !pb-28 max-w-7xl mx-auto w-full">
                    {children}
                </div>
            </main>
            {!isSuperAdmin && hasChatModule && <ChatWidget />}
        </div>
    );
}
