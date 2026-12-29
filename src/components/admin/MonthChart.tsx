"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export default function MonthChart({ data }: { data: { month: string; appointments: number }[] }) {
    return (
        <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={data} margin={{ left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#8a9aa6" strokeOpacity={0.3} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: "currentColor" }} />
                <YAxis tick={{ fontSize: 12, fill: "currentColor" }} allowDecimals={false} />
                <Tooltip contentStyle={{ color: "#171717" }} formatter={(v) => [v, "Citas"]} />
                <Area type="monotone" dataKey="appointments" stroke="var(--color-tertiary)" fill="var(--color-tertiary)" fillOpacity={0.15} strokeWidth={2} />
            </AreaChart>
        </ResponsiveContainer>
    );
}
