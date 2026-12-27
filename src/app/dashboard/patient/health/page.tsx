"use client";

import { useSession } from "next-auth/react";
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
    const user = session?.user as { name?: string; profileId?: string } | undefined;
    if (!user?.profileId) return <Loading failed={false} retry={() => { }} />;
    const id = user.profileId;
    return (
        <div className="max-w-3xl space-y-8 pb-20">
            <section className="space-y-4"><h2 className={TITLE}>Consentimientos</h2><Consents patientId={id} patientName={user.name || ""} staff={false} /></section>
            <section className="space-y-4"><h2 className={TITLE}>Presupuestos y pagos</h2><Budgets id={id} /></section>
            <section className="space-y-4"><h2 className={TITLE}>Fórmulas y certificados</h2><Papers id={id} /></section>
            <section className="space-y-4"><h2 className={TITLE}>Mis datos</h2><Details patientId={id} /></section>
        </div>
    );
}
