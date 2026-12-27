"use client";

import { useRef, useState } from "react";
import { SECONDARY } from "./shared";

/** Firma con el dedo o el mouse. Entrega un PNG transparente en data URL. */
export default function SignaturePad({ onChange }: { onChange: (png: string | null) => void }) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const last = useRef<{ x: number; y: number } | null>(null);
    const length = useRef(0);
    const [empty, setEmpty] = useState(true);

    const point = (e: React.PointerEvent) => {
        const c = canvas.current!, r = c.getBoundingClientRect();
        return { x: (e.clientX - r.left) * (c.width / r.width), y: (e.clientY - r.top) * (c.height / r.height) };
    };
    const move = (e: React.PointerEvent) => {
        if (!last.current) return;
        const p = point(e), g = canvas.current!.getContext("2d")!;
        g.strokeStyle = "#14212b"; g.lineWidth = 4; g.lineCap = "round"; g.lineJoin = "round";
        g.beginPath(); g.moveTo(last.current.x, last.current.y); g.lineTo(p.x, p.y); g.stroke();
        length.current += Math.hypot(p.x - last.current.x, p.y - last.current.y);
        last.current = p;
    };
    const end = () => {
        if (!last.current) return;
        last.current = null;
        // Un toque suelto no es una firma
        if (length.current > 80) { setEmpty(false); onChange(canvas.current!.toDataURL("image/png")); }
    };
    const clear = () => {
        const c = canvas.current!;
        c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
        length.current = 0; setEmpty(true); onChange(null);
    };
    return (
        <div>
            <canvas ref={canvas} width={800} height={280} aria-label="Espacio para firmar" className="w-full touch-none rounded-xl border-2 border-dashed border-gray-400 bg-white"
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); last.current = point(e); }} onPointerMove={move} onPointerUp={end} onPointerCancel={end} />
            <div className="mt-2 flex items-center justify-between gap-3">
                <span className="text-sm text-gray-600 dark:text-gray-400">{empty ? "Firma dentro del recuadro" : "Firma lista"}</span>
                <button type="button" onClick={clear} className={SECONDARY}>Borrar firma</button>
            </div>
        </div>
    );
}
