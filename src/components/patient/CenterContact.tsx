"use client";

import { useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { errorText, SECONDARY } from "@/components/patient-file/shared";
import { openChat } from "@/components/chat/ChatWidget";
import { internationalPhone } from "@/lib/whatsapp";

export interface Center { name: string; address: string | null; phone: string | null; specialty: string }

/** Teléfono, WhatsApp y chat del centro. */
export function CenterButtons({ center }: { center: Center | null }) {
    const wa = internationalPhone(center?.phone);
    return (
        <div className="flex flex-wrap gap-2">
            {center?.phone && <a href={`tel:${center.phone.replace(/[^\d+]/g, "")}`} className={SECONDARY}>Llamar al centro</a>}
            {wa && <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={SECONDARY}>WhatsApp</a>}
            <button type="button" onClick={() => openChat("")} className={SECONDARY}>Escribir por el chat</button>
        </div>
    );
}

/** Pedido al centro con un toque: queda en el chat de administración. */
export function RequestButton({ kind, label, done, className = SECONDARY }: { kind: "history" | "correct" | "delete" | "assign" | "recharge"; label: string; done: string; className?: string }) {
    const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
    if (state === "sent") return <p role="status" className="min-h-11 flex items-center text-sm font-semibold text-gray-900">{done}</p>;
    return <button type="button" disabled={state === "busy"} className={className} onClick={async () => {
        setState("busy");
        try { await axios.post("/api/patient/requests", { kind }); setState("sent"); } catch (e) { toast.error(errorText(e)); setState("idle"); }
    }}>{label}</button>;
}
