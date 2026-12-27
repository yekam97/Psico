"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

// La API de voz del navegador no está en los tipos de TypeScript.
interface Recognition {
    lang: string; continuous: boolean; interimResults: boolean;
    start(): void; stop(): void; abort(): void;
    onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
    onend: (() => void) | null;
    onerror: ((e: { error: string }) => void) | null;
}

const noSubscribe = () => () => { };
const hasSpeech = () => "SpeechRecognition" in window || "webkitSpeechRecognition" in window;

/** Dictado del navegador en español. `supported` es false donde no existe (Firefox). */
export function useDictation(handlers: { onFinal: (text: string) => void; onPartial: (text: string) => void; onError: (message: string) => void }) {
    const supported = useSyncExternalStore(noSubscribe, hasSpeech, () => false);
    const [listening, setListening] = useState(false);
    const recognition = useRef<Recognition | null>(null);
    const latest = useRef(handlers);
    useEffect(() => { latest.current = handlers; });
    useEffect(() => () => { const r = recognition.current; if (r) { r.onend = r.onresult = r.onerror = null; r.abort(); } }, []);

    const toggle = () => {
        if (listening) return recognition.current?.stop();
        const w = window as unknown as Record<string, new () => Recognition>;
        const r = new (w.SpeechRecognition || w.webkitSpeechRecognition)();
        r.lang = "es-CO"; r.continuous = true; r.interimResults = true;
        r.onresult = (e) => {
            let partial = "";
            for (let i = e.resultIndex; i < e.results.length; i++) {
                const t = e.results[i][0].transcript;
                if (e.results[i].isFinal) latest.current.onFinal(t); else partial += t;
            }
            latest.current.onPartial(partial);
        };
        r.onerror = (e) => {
            if (e.error === "no-speech" || e.error === "aborted") return;
            latest.current.onError(e.error === "not-allowed" ? "El navegador no tiene permiso para usar el micrófono." : "El micrófono no respondió. Puedes escribir la orden.");
        };
        r.onend = () => { setListening(false); latest.current.onPartial(""); };
        recognition.current = r;
        try { r.start(); setListening(true); } catch { latest.current.onError("No se pudo iniciar el micrófono."); }
    };
    return { supported, listening, toggle };
}
