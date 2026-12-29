/** Archivo .ics de una cita, para guardarla en el calendario del celular. */
export function icsLink(a: { id: string; startTime: string; endTime: string; title: string; place: string }) {
    const stamp = (d: string) => new Date(d).toISOString().replace(/[-:]|\.\d{3}/g, ""), esc = (s: string) => s.replace(/([\\;,])/g, "\\$1").replace(/\n/g, "\\n");
    const text = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HealthSaaS//Citas//ES", "BEGIN:VEVENT", `UID:${a.id}@healthsaas`, `DTSTAMP:${stamp(a.startTime)}`, `DTSTART:${stamp(a.startTime)}`, `DTEND:${stamp(a.endTime)}`, `SUMMARY:${esc(a.title)}`, `LOCATION:${esc(a.place)}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    return `data:text/calendar;charset=utf-8,${encodeURIComponent(text)}`;
}
