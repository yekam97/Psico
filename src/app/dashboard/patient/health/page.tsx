"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { RequestButton } from "@/components/patient/CenterContact";
import Consents from "@/components/patient-file/Consents";
import Details from "@/components/patient-file/Details";
import { DocumentList } from "@/components/patient-file/Documents";
import { type Account, Balance, BudgetCard } from "@/components/patient-file/Money";
import { CARD, Loading, useApi } from "@/components/patient-file/shared";

const TITLE = "text-xl font-semibold text-gray-900";

function Budgets({ id }: { id: string }) {
    const { data, failed, reload } = useApi<Account>(`/api/clinical/${id}/budgets`);
    if (!data) return <Loading failed={failed} retry={reload} />;
    const visible = data.budgets.filter((b) => b.status !== "VOID");
    return <>{visible.length + data.payments.length > 0 && <Balance a={data} />}{visible.length ? visible.map((b) => <BudgetCard key={b.id} b={b} staff={false} onDone={reload} />) : <p className={CARD}>No tienes presupuestos.</p>}</>;
}
function Papers({ id }: { id: string }) {
    const { data, failed, reload } = useApi<React.ComponentProps<typeof DocumentList>["docs"]>(`/api/clinical/${id}/documents`);
    if (!data) return <Loading failed={failed} retry={reload} />;
    return data.length ? <DocumentList docs={data} /> : <p className={CARD}>No tienes documentos.</p>;
}

export default function MyHealthPage() {
    const { data: session } = useSession();
    const user = session?.user as { name?: string; profileId?: string; actingName?: string | null } | undefined;
    if (!user?.profileId) return <Loading failed={false} retry={() => { }} />;
    return <Health key={user.profileId} id={user.profileId} name={user.name || ""} child={user.actingName || null} />;
}

function Health({ id, name, child }: { id: string; name: string; child: string | null }) {
    const { data: details, failed, reload } = useApi<{ documentNumber: string | null }>(`/api/clinical/${id}/details`);
    if (!details) return <Loading failed={failed} retry={reload} />;
    return (
        <div className="max-w-3xl space-y-8">
            {child && <p className={CARD}>Estás viendo la información de <strong>{child}</strong>. Para cambiar de persona, vuelve a Mis Reservas.</p>}
            {/* Quien firma es la persona de la sesión: si es el acudiente, escribe su propio documento */}
            <section className="space-y-4"><h2 className={TITLE}>Consentimientos</h2><Consents patientId={id} patientName={name} staff={false} signerId={child ? "" : details.documentNumber ?? ""} /></section>
            <section className="space-y-4"><h2 className={TITLE}>Presupuestos y pagos</h2><Budgets id={id} /></section>
            <section className="space-y-4"><h2 className={TITLE}>Fórmulas y certificados</h2><Papers id={id} /></section>
            <section className="space-y-4"><h2 className={TITLE}>{child ? `Datos de ${child}` : "Mis datos"}</h2><Details patientId={id} /></section>
            <section className="space-y-4"><h2 className={TITLE}>Historia clínica y privacidad</h2>
                <div className={CARD}>
                    <p>Pídele a tu centro lo que necesites. La solicitud llega a su chat.</p>
                    <div className="flex flex-col items-start gap-2">
                        <RequestButton kind="history" label="Pedir copia de mi historia clínica" done="Solicitud enviada: copia de la historia." />
                        <RequestButton kind="correct" label="Pedir que corrijan mis datos" done="Solicitud enviada: corregir datos." />
                        <RequestButton kind="delete" label="Pedir que eliminen mis datos" done="Solicitud enviada: eliminar datos." />
                    </div>
                    <p className="text-sm">La historia clínica se debe conservar por ley aunque pidas eliminar otros datos. <Link href="/privacy" className="font-semibold text-primary underline">Política de datos</Link></p>
                </div>
            </section>
        </div>
    );
}
