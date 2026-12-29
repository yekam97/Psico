import ScheduleEditor from "@/components/schedule/ScheduleEditor";

export default function AvailabilityPage() {
    return (
        <div className="max-w-3xl space-y-5">
            <div>
                <h2 className="text-3xl font-light text-gray-800">Mi horario</h2>
                <p className="text-gray-600 mt-1">Los pacientes solo pueden pedir cita en estas horas. Los cambios no mueven las citas que ya existen.</p>
            </div>
            <ScheduleEditor professionalId="me" />
        </div>
    );
}
