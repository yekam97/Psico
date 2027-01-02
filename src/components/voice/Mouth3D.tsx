"use client";

import { useEffect, useRef } from "react";
import type { Finding, Surface } from "@/lib/voice/parser";
import type { Mouth } from "@/lib/three/mouth";
import type { Stage } from "@/lib/three/stage";

/** Movimiento de cámara pedido. Cada objeto nuevo es una orden nueva. */
export type Camera = { tooth: number } | { view: string } | { zoom: number };

interface Mouth3DProps {
    findings: Finding[];
    open: boolean;
    tooth: number | null;
    roots: boolean;
    /** Implante por piezas: 0 separado, 1 armado, null para ver la boca. */
    implant: { tooth: number; build: 0 | 1 } | null;
    /** Simulación de ortodoncia, de 0 a 100. 100 = alineados. */
    progress: number;
    camera: Camera | null;
    onPick: (tooth: number, face: Surface) => void;
    onReady: () => void;
    /** Sin 3D en este equipo ("fail") o demasiado lento ("slow"). */
    onFail: (why: "fail" | "slow") => void;
}

export default function Mouth3D(props: Mouth3DProps) {
    const { findings, open, tooth, roots, implant, progress, camera } = props;
    const box = useRef<HTMLDivElement>(null), labels = useRef<HTMLDivElement>(null);
    const ref = useRef<{ stage: Stage; mouth: Mouth; focus: (c: Camera | null) => void } | null>(null);
    const latest = useRef(props);
    useEffect(() => { latest.current = props; });

    const apply = () => {
        const r = ref.current, p = latest.current;
        if (!r) return;
        const m = r.mouth;
        m.open = p.open ? 1 : 0; m.clear = p.roots; m.sel = p.tooth; m.progress = p.progress / 100;
        m.paint(p.findings);
        const lab = p.implant?.tooth ?? null;
        if (m.labOf !== lab) m.showLab(lab);
        m.build = p.implant?.build ?? 0;
        r.stage.tags();
    };

    useEffect(() => {
        let gone = false;
        // La librería 3D se descarga solo al abrir un odontograma
        Promise.all([import("@/lib/three/stage"), import("@/lib/three/mouth")]).then(([{ Stage }, { Mouth, VIEWS }]) => {
            if (gone || !box.current || !labels.current) return;
            const mouth = new Mouth(), stage = new Stage(box.current, labels.current, mouth);
            stage.onPick = (hit) => { const { n, face } = mouth.hit(hit); latest.current.onPick(n, face); };
            stage.onSlow = () => latest.current.onFail("slow");
            const focus = (c: Camera | null) => { if (!c) return; if ("zoom" in c) stage.zoom(c.zoom); else if ("view" in c) { if (VIEWS[c.view]) stage.look(VIEWS[c.view]); } else stage.look(mouth.focus(c.tooth)); };
            ref.current = { stage, mouth, focus };
            apply(); stage.look(VIEWS.Frente, true); focus(latest.current.camera); latest.current.onReady();
        }).catch((e) => { console.error("No se pudo mostrar la boca 3D:", e); if (!gone) latest.current.onFail("fail"); });
        return () => { gone = true; ref.current?.stage.dispose(); ref.current = null; };
    }, []);

    useEffect(apply, [findings, open, tooth, roots, implant, progress]);
    useEffect(() => { ref.current?.focus(camera); }, [camera]);

    return (
        <div ref={box} role="img" aria-label="Boca en 3D. Los dientes también se eligen con los botones numerados de abajo." className="mouth3d absolute inset-0 overflow-hidden [&_canvas]:block">
            <div ref={labels} aria-hidden="true" className="tags" />
        </div>
    );
}
