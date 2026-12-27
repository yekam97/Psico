import Link from "next/link";
import Logo from "@/components/Logo";
import ContactForm from "@/components/landing/ContactForm";
import SavingsCalculator from "@/components/landing/SavingsCalculator";
import { mouth } from "@/lib/voice/scenes";
import { decodeTooth } from "@/lib/voice/parser";
import {
  Calendar,
  Video,
  FileText,
  Mail,
  Phone,
  CheckCircle2
} from "lucide-react";

// Boca de ejemplo: el mismo dibujo que usa la historia clínica.
const DEMO_MOUTH = mouth([decodeTooth(16, "Caries oclusal y mesial"), decodeTooth(11, "Corona"), decodeTooth(24, "Resina distal"), decodeTooth(36, "Endodoncia")], true, 16)
  .replace(/ tabindex="0" role="button"/g, "");

export default function Home() {
  return (
    <div className="min-h-screen bg-[#fcfdfc] text-[#2c3e50] selection:bg-primary/20">
      {/* Navigation */}
      <nav className="flex items-center justify-between px-8 py-6 md:px-16 sticky top-0 bg-white/80 backdrop-blur-md z-50">
        <Logo brandSubtitle="Gestión de Centros" />
        <Link href="/login" className="md:hidden min-h-11 flex items-center font-bold text-primary">Acceso</Link>
        <div className="hidden space-x-8 md:flex items-center">
          <Link href="/about" className="hover:text-primary transition-colors font-medium">Nosotros</Link>
          <Link href="/ayuda" className="hover:text-primary transition-colors font-medium">Ayuda</Link>
          <Link href="/login" className="bg-primary text-white px-6 py-2 rounded-full hover:bg-primary-dark transition-all shadow-md font-bold">
            Acceso
          </Link>
        </div>
      </nav>

      {/* Hero Section */}
      <main className="px-8 md:px-16 pt-12 md:pt-24 pb-20">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center gap-16">
          <div className="flex-1 space-y-8 animate-in fade-in slide-in-from-left-4 duration-700">
            <div className="inline-flex items-center gap-2 bg-secondary/10 text-secondary px-4 py-2 rounded-full text-xs font-bold uppercase tracking-widest">
              Software para Centros de Salud
            </div>
            <h1 className="text-5xl md:text-7xl font-light leading-tight text-gray-900">
              Gestiona tu centro con <span className="italic font-normal text-primary">inteligencia</span>.
            </h1>
            <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
              HealthSaaS es el ecosistema digital diseñado para simplificar la administración de centros de salud — psicología, odontología, ortodoncia y otras especialidades. Citas, historias clínicas y telemedicina en un solo lugar.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 pt-4">
              <Link href="/registro" className="bg-primary text-white px-10 py-5 rounded-2xl text-lg font-bold shadow-xl hover:translate-y-[-2px] hover:shadow-2xl transition-all text-center">
                Comenzar Gratis
              </Link>
              <Link href="#contacto" className="border border-gray-200 px-10 py-5 rounded-2xl text-lg font-medium hover:bg-gray-50 transition-all text-center">
                Solicitar Demo
              </Link>
            </div>
          </div>
          <div className="flex-1 relative animate-in fade-in slide-in-from-right-4 duration-700">
            <div className="w-full aspect-square rounded-[4rem] overflow-hidden shadow-2xl relative bg-gradient-to-br from-primary/5 via-white to-secondary/10 border border-gray-100">
              {/* Abstract brand-gradient composition — no stock photography,
                  just the mark itself on soft blurred color fields sampled
                  from the logo's own gradient. */}
              <div className="absolute -top-16 -left-16 w-64 h-64 rounded-full bg-primary/20 blur-[70px]" />
              <div className="absolute top-1/3 -right-20 w-72 h-72 rounded-full bg-secondary/25 blur-[80px]" />
              <div className="absolute -bottom-20 left-1/4 w-64 h-64 rounded-full bg-tertiary/20 blur-[70px]" />

              <div className="absolute inset-0 flex items-center justify-center">
                <img src="/brand/icon.png" alt="" className="w-2/5 h-2/5 object-contain drop-shadow-xl" />
              </div>

              <div className="absolute top-10 left-10 bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg px-5 py-4 flex items-center gap-3 border border-white">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                  <Calendar size={18} />
                </div>
                <div>
                  <p className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">Citas hoy</p>
                  <p className="text-lg font-bold text-gray-800 leading-none">24</p>
                </div>
              </div>

              <div className="absolute bottom-12 right-8 bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg px-5 py-4 flex items-center gap-3 border border-white">
                <div className="w-10 h-10 rounded-xl bg-secondary/10 flex items-center justify-center text-secondary shrink-0">
                  <CheckCircle2 size={18} />
                </div>
                <div>
                  <p className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">Sesión completada</p>
                  <p className="text-sm font-bold text-gray-800 leading-none">Hace 2 min</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Social Proof (Current Clients) */}
      <section className="bg-white py-20 border-y border-gray-50">
        <div className="max-w-7xl mx-auto px-8">
          <p className="text-center text-xs font-bold text-gray-400 uppercase tracking-[0.3em] mb-12">Centros que potencian su gestión con nosotros</p>
          <div className="flex flex-wrap justify-center gap-12 md:gap-24 opacity-40 grayscale hover:grayscale-0 transition-all duration-500">
            <div className="text-2xl font-serif font-bold italic">Minerva</div>
            <div className="text-2xl font-serif font-bold">PsicoRed</div>
          </div>
        </div>
      </section>

      {/* Value Proposition Grid */}
      <section className="px-8 md:px-16 py-32 bg-gray-50/50">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-20 space-y-4">
            <h2 className="text-4xl font-light text-gray-900">Todo lo que tu centro necesita</h2>
            <p className="text-gray-500">Herramientas diseñadas por profesionales de la salud para profesionales de la salud.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                title: "Agenda Médica",
                desc: "Gestión de citas con recordatorios automáticos el día anterior y política de cancelación de 12 horas.",
                icon: <Calendar className="text-primary" size={32} />
              },
              {
                title: "Historias Clínicas",
                desc: "Registros digitales seguros, privados y accesibles desde cualquier lugar siguiendo normativas de salud.",
                icon: <FileText className="text-secondary" size={32} />
              },
              {
                title: "Telemedicina Integrada",
                desc: "Sesiones virtuales inmediatas con integración nativa de Google Meet sin configuraciones complejas.",
                icon: <Video className="text-tertiary" size={32} />
              }
            ].map((item, id) => (
              <div key={id} className="p-12 rounded-[3rem] bg-white shadow-sm hover:shadow-2xl transition-all border border-gray-100 hover:border-transparent group">
                <div className="w-16 h-16 rounded-2xl bg-gray-50 flex items-center justify-center mb-8 group-hover:scale-110 transition-transform">
                  {item.icon}
                </div>
                <h3 className="text-2xl font-light mb-4 group-hover:text-primary transition-colors">{item.title}</h3>
                <p className="text-gray-500 leading-relaxed text-sm">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Historia por voz */}
      <section className="bg-[#0e2639] text-white px-6 md:px-16 py-20">
        <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-10 items-center">
          <div className="space-y-5">
            <h2 className="text-4xl md:text-5xl font-light leading-tight">Dices «caries en el 16» y el diente se pinta</h2>
            <p className="text-lg text-white/85">Dictas, ves el dibujo y confirmas. Funciona para odontología, psicología, optometría y medicina. La agenda también se maneja por voz.</p>
            <Link href="/registro" className="inline-flex min-h-12 items-center rounded-2xl bg-secondary px-7 font-bold text-primary-dark">Pruébalo gratis</Link>
          </div>
          <div className="[&_svg]:w-full [&_svg]:h-auto [&_svg]:max-h-[520px]" dangerouslySetInnerHTML={{ __html: DEMO_MOUTH }} />
        </div>
      </section>

      {/* Calculadora de ahorro */}
      <section id="ahorro" className="px-6 md:px-16 py-20 bg-white">
        <div className="max-w-5xl mx-auto space-y-10">
          <h2 className="text-4xl font-light text-gray-900">¿Cuánto tiempo ganarías?</h2>
          <SavingsCalculator />
        </div>
      </section>

      {/* Contact Section */}
      <section id="contacto" className="px-8 md:px-16 py-32 bg-primary text-white overflow-hidden relative">
        <div className="absolute top-0 right-0 w-96 h-96 bg-secondary/10 rounded-full blur-[100px] -mr-48 -mt-48" />
        <div className="max-w-7xl mx-auto relative z-10">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-20 items-center">
            <div className="space-y-8">
              <h2 className="text-4xl md:text-6xl font-light leading-tight">
                Impulsa tu centro <span className="italic text-secondary">hoy mismo</span>.
              </h2>
              <p className="text-white/60 text-lg max-w-md">
                Agenda una breve llamada de 15 minutos para enseñarte cómo HealthSaaS puede ahorrarte horas de gestión administrativa cada semana.
              </p>
              <div className="space-y-4 pt-4">
                <a href="mailto:yeisongamba97@gmail.com" className="flex items-center gap-4 text-white/80 hover:text-white transition-colors w-fit">
                  <div className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center">
                    <Mail size={20} />
                  </div>
                  <span className="select-text">yeisongamba97@gmail.com</span>
                </a>
                <a href="tel:+573175244453" className="flex items-center gap-4 text-white/80 hover:text-white transition-colors w-fit">
                  <div className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center">
                    <Phone size={20} />
                  </div>
                  <span className="select-text">+57 317 524 4453</span>
                </a>
              </div>
            </div>
            <div className="bg-white rounded-[3rem] p-8 md:p-12 shadow-2xl relative">
              <ContactForm />
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-primary-dark text-white py-12 px-8 border-t border-white/5">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-8 opacity-60">
          <Logo theme="dark" variant="isotipo" brandSubtitle="Management" />
          <div className="flex gap-8 text-xs font-bold uppercase tracking-[0.2em]">
            <Link href="/about" className="hover:text-secondary whitespace-nowrap">Nosotros</Link>
            <Link href="/ayuda" className="hover:text-secondary whitespace-nowrap">Ayuda</Link>
            <Link href="/privacy" className="hover:text-secondary whitespace-nowrap">Privacidad</Link>
          </div>
          <p className="text-[10px] tracking-widest uppercase">© 2026 HealthSaaS Group. Bogotá, Colombia.</p>
        </div>
      </footer>
    </div>
  );
}
