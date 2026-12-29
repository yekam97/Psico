"use client";

import { getSession, signOut } from "next-auth/react";
import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { useSession } from "next-auth/react";
import axios from "axios";

export interface BrandingConfig {
    name: string;
    logoUrl: string | null;
    primaryColor: string;
    secondaryColor: string;
    tertiaryColor: string;
    specialty: string | null;
    // null = no plan assigned = unlimited/all modules (see src/lib/specialty.ts hasModule)
    modules: string[] | null;
}

const DEFAULT_BRANDING: BrandingConfig = {
    name: "HealthSaaS",
    logoUrl: null,
    primaryColor: "#1E5078",
    secondaryColor: "#34B8A0",
    tertiaryColor: "#3282B4",
    specialty: null,
    modules: null
};

// Errores que cualquier pantalla puede mostrar tal cual: sin red, o sesión que
// venció o perdió el acceso (en ese caso se vuelve a la entrada).
let leaving = false;
axios.interceptors.response.use(undefined, async (error) => {
    if (axios.isAxiosError(error) && !error.response && error.code !== "ERR_CANCELED") {
        Object.assign(error, { response: { status: 0, data: { error: "No hay conexión a internet. Revisa tu señal e inténtalo de nuevo." } } });
    } else if (error.response?.status === 401 && !leaving && window.location.pathname.startsWith("/dashboard")) {
        const session = await getSession().catch(() => undefined);
        if (session === null || (session?.user as { revoked?: boolean } | undefined)?.revoked) {
            leaving = true;
            error.response.data = { error: "Tu sesión terminó. Entra de nuevo." };
            await signOut({ callbackUrl: "/login?sesion=terminada" });
        }
    }
    return Promise.reject(error);
});

const BrandingContext = createContext<{
    branding: BrandingConfig;
    refreshBranding: () => Promise<void>;
}>({
    branding: DEFAULT_BRANDING,
    refreshBranding: async () => { }
});

export function BrandingProvider({ children }: { children: ReactNode }) {
    const { data: session, status } = useSession();
    const [branding, setBranding] = useState<BrandingConfig>(DEFAULT_BRANDING);

    const fetchBranding = async () => {
        try {
            const res = await axios.get("/api/branding");
            const data = res.data;
            setBranding({
                name: data.name || DEFAULT_BRANDING.name,
                logoUrl: data.logoUrl || null,
                primaryColor: data.primaryColor || DEFAULT_BRANDING.primaryColor,
                secondaryColor: data.secondaryColor || DEFAULT_BRANDING.secondaryColor,
                tertiaryColor: data.tertiaryColor || DEFAULT_BRANDING.tertiaryColor,
                specialty: data.specialty || null,
                modules: data.modules === null ? null : (Array.isArray(data.modules) ? data.modules : null)
            });
        } catch (e) {
            console.warn("Could not fetch company branding, using defaults.", e);
        }
    };

    // Fetch whenever the *actual identified account* changes, not just the
    // coarse auth status. `status` alone stays "authenticated" if one user
    // logs in right after another without an intermediate "unauthenticated"
    // tick (e.g. signing into a different company's account in the same
    // tab) — depending only on `status` left this branding stuck showing
    // the *previous* user's company (wrong name/logo/colors/specialty)
    // until a full page reload. companyId is what branding is actually
    // scoped by, so key the refetch on that.
    const companyId = (session?.user as any)?.companyId;
    useEffect(() => {
        if (status === "authenticated") {
            fetchBranding();
        } else if (status === "unauthenticated") {
            setBranding(DEFAULT_BRANDING);
        }
    }, [status, companyId]);

    // Apply CSS variables to :root on every branding change
    useEffect(() => {
        const root = document.documentElement, primary = readable(branding.primaryColor);
        root.style.setProperty("--color-primary", primary);
        root.style.setProperty("--color-secondary", branding.secondaryColor);
        root.style.setProperty("--color-tertiary", branding.tertiaryColor);

        // Compute light/dark shades automatically (+15% lightness, -15% lightness)
        root.style.setProperty("--color-primary-light", lighten(primary, 20));
        root.style.setProperty("--color-primary-dark", darken(primary, 15));
        root.style.setProperty("--color-secondary-light", lighten(branding.secondaryColor, 20));
        root.style.setProperty("--color-secondary-dark", darken(branding.secondaryColor, 15));
    }, [branding]);

    return (
        <BrandingContext.Provider value={{ branding, refreshBranding: fetchBranding }}>
            {children}
        </BrandingContext.Provider>
    );
}

export function useBranding() {
    return useContext(BrandingContext);
}

// --- Color utility helpers ---

/** Oscurece el color de marca hasta que la letra blanca se lea encima (contraste 4,5 a 1). */
export function readable(hex: string): string {
    const contrast = (h: string) => {
        const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
        return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
    };
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return "#1E5078";
    let color = hex;
    for (let i = 0; i < 25 && contrast(color) < 4.5; i++) color = darken(color, 4);
    return color;
}

function hexToHsl(hex: string): [number, number, number] {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;

    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
            case g: h = ((b - r) / d + 2) / 6; break;
            case b: h = ((r - g) / d + 4) / 6; break;
        }
    }

    return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

function hslToHex(h: number, s: number, l: number): string {
    s /= 100; l /= 100;
    const a = s * Math.min(l, 1 - l);
    const f = (n: number) => {
        const k = (n + h / 30) % 12;
        const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
        return Math.round(255 * color).toString(16).padStart(2, "0");
    };
    return `#${f(0)}${f(8)}${f(4)}`;
}

function lighten(hex: string, amount: number): string {
    try {
        const [h, s, l] = hexToHsl(hex);
        return hslToHex(h, s, Math.min(100, l + amount));
    } catch { return hex; }
}

function darken(hex: string, amount: number): string {
    try {
        const [h, s, l] = hexToHsl(hex);
        return hslToHex(h, s, Math.max(0, l - amount));
    } catch { return hex; }
}
