"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";

const PREFIX = "borrador:";

/** Borra todos los borradores de esta pestaña. Se llama al cerrar sesión. */
export function clearDrafts() {
    try { Object.keys(sessionStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => sessionStorage.removeItem(k)); } catch { /* sin almacenamiento */ }
}

/** Agrega filas a un borrador que otra pantalla abrirá con `useDraft`. Devuelve false si ya estaban todas. */
export function pushDraft<T>(userId: string, key: string, rows: T[]): boolean {
    const full = `${PREFIX}${userId}:${key}`;
    let now: T[] = [];
    try { now = JSON.parse(sessionStorage.getItem(full) || "[]"); } catch { /* vacío */ }
    const fresh = rows.filter((r) => !now.some((n) => JSON.stringify(n) === JSON.stringify(r)));
    if (fresh.length) sessionStorage.setItem(full, JSON.stringify([...now, ...fresh]));
    return fresh.length > 0;
}

/**
 * Estado que sobrevive a recargar o salir de la página mientras la pestaña siga
 * abierta. Va por usuario y no sale del navegador; al cerrarlo desaparece.
 */
export function useDraft<T>(key: string, empty: T, isEmpty: (v: T) => boolean): [T, (v: T | ((p: T) => T)) => void, boolean] {
    const userId = (useSession().data?.user as { id?: string } | undefined)?.id;
    const full = userId ? `${PREFIX}${userId}:${key}` : null;
    const [value, setValue] = useState<T>(empty);
    const [restored, setRestored] = useState(false);
    const [loaded, setLoaded] = useState<string | null>(null);

    useEffect(() => {
        if (!full) return;
        let saved: T | null = null;
        try { const raw = sessionStorage.getItem(full); if (raw) saved = JSON.parse(raw); } catch { /* sin almacenamiento */ }
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (saved !== null && !isEmpty(saved)) { setValue((now) => isEmpty(now) ? saved! : now); setRestored(true); }
        setLoaded(full);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [full]);

    useEffect(() => {
        if (!full || loaded !== full) return;
        try { if (isEmpty(value)) sessionStorage.removeItem(full); else sessionStorage.setItem(full, JSON.stringify(value)); } catch { /* sin almacenamiento */ }
        if (isEmpty(value)) return;
        const warn = (e: BeforeUnloadEvent) => e.preventDefault();
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [full, loaded, value]);

    return [value, useCallback((v) => setValue(v), []), restored];
}
