"use client";

import { useEffect, useRef } from "react";
import type { BodyFacts, BodyType } from "@/lib/voice/body";
import type { Body } from "@/lib/three/body";
import type { Stage } from "@/lib/three/stage";
import type { Camera } from "./Mouth3D";

interface Body3DProps {
    type: BodyType;
    facts: BodyFacts;
    /** Por dentro se ven los órganos. */
    inside: boolean;
    camera: Camera | null;
    onPick: (zone: { z: string; d: string }) => void;
    onReady: () => void;
    onFail: (why: "fail" | "slow") => void;
}

export default function Body3D(props: Body3DProps) {
    const { type, facts, inside, camera } = props;
    const box = useRef<HTMLDivElement>(null), labels = useRef<HTMLDivElement>(null);
    const ref = useRef<{ stage: Stage; body: Body; focus: (c: Camera | null) => void } | null>(null);
    const latest = useRef(props);
    useEffect(() => { latest.current = props; });

    useEffect(() => {
        let gone = false;
        Promise.all([import("@/lib/three/stage"), import("@/lib/three/body")]).then(([{ Stage }, { Body, startOf, viewsOf }]) => {
            if (gone || !box.current || !labels.current) return;
            const body = new Body(type), stage = new Stage(box.current, labels.current, body);
            stage.onPick = (hit) => { const z = body.zone(hit); if (z) latest.current.onPick(z); };
            stage.onSlow = () => latest.current.onFail("slow");
            const focus = (c: Camera | null) => { if (!c) return; if ("zoom" in c) stage.zoom(c.zoom); else if ("view" in c && viewsOf(type)[c.view]) stage.look(viewsOf(type)[c.view]); };
            ref.current = { stage, body, focus };
            body.inside = latest.current.inside; body.show(latest.current.facts); stage.tags();
            stage.look(startOf(type), true); focus(latest.current.camera); latest.current.onReady();
        }).catch((e) => { console.error("No se pudo mostrar el cuerpo 3D:", e); if (!gone) latest.current.onFail("fail"); });
        return () => { gone = true; ref.current?.stage.dispose(); ref.current = null; };
    }, [type]);

    useEffect(() => { const r = ref.current; if (!r) return; r.body.show(facts); r.stage.tags(); }, [facts]);
    useEffect(() => { const r = ref.current; if (!r) return; r.body.mode(inside); r.stage.redraw(); }, [inside]);
    useEffect(() => { ref.current?.focus(camera); }, [camera]);

    return (
        <div ref={box} role="img" aria-label="Cuerpo en 3D. Todo lo que muestra está escrito abajo, y las zonas también se eligen en la lista." className="mouth3d absolute inset-0 overflow-hidden [&_canvas]:block">
            <div ref={labels} aria-hidden="true" className="tags" />
        </div>
    );
}
