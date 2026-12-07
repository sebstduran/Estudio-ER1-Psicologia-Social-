import Link from "next/link";
import { requireCoordinador } from "@/lib/require-coordinador";
import { resumenNiveles, type ResumenNivel } from "@/lib/panel";
import { Button, Card } from "@/components/ui";
import { RutaProgreso } from "@/components/ruta-progreso";
import { NuevoNivelPanel } from "./nuevo-nivel-panel";

const FASE_LABEL = { BASE: "línea base", SEGUIMIENTO: "seguimiento", CIERRE: "cierre" } as const;
const ETAPAS = [
  { numero: 1, titulo: "Preparar", apoyo: "Nivel y equipo" },
  { numero: 2, titulo: "Responder", apoyo: "Enlace docente" },
  { numero: 3, titulo: "Subir acta", apoyo: "Evidencia de reunión" },
  { numero: 4, titulo: "Resultados", apoyo: "Análisis y acciones" },
] as const;

function siguientePaso(nivel: ResumenNivel) {
  if (nivel.pasoConfiguracion < 5) return { numero: "01", titulo: "Prepara la comunidad", ayuda: "Define nivel, asignaturas, docentes y competencias.", boton: "Continuar preparando", href: `/niveles/${nivel.id}` };
  if (nivel.docentesEsperados === 0) return { numero: "01", titulo: "Conecta al equipo", ayuda: "Asigna a cada docente una asignatura vinculada a las competencias para crear sus preguntas.", boton: "Revisar equipo", href: `/niveles/${nivel.id}/configurar/docentes` };
  if (!nivel.evaluado && nivel.docentesQueRespondieron < nivel.docentesEsperados) {
    const faltan = nivel.docentesEsperados - nivel.docentesQueRespondieron;
    return nivel.docentesQueRespondieron === 0
      ? { numero: "02", titulo: "Comparte los enlaces docentes", ayuda: "El equipo responde sin cuenta ni contraseña.", boton: "Copiar enlaces", href: `/niveles/${nivel.id}?ver=respuestas#respuestas-docentes` }
      : { numero: "02", titulo: "Reúne las respuestas", ayuda: `Faltan ${faltan} por completar.`, boton: "Revisar respuestas", href: `/niveles/${nivel.id}?ver=respuestas#respuestas-docentes` };
  }
  if (!nivel.actaSubida) return { numero: "03", titulo: "Sube el acta", ayuda: "Puedes subirla mientras el equipo responde.", boton: "Subir acta de la reunión", href: `/niveles/${nivel.id}#cargar-acta` };
  return { numero: "04", titulo: nivel.reunionFase === "CIERRE" ? "Revisa el cierre del período" : "Revisa los resultados", ayuda: nivel.docentesQueRespondieron < nivel.docentesEsperados ? "Resultado preliminar: aún faltan evaluaciones por completar." : "Revisa las prioridades y registra los acuerdos.", boton: "Ver resultados", href: `/niveles/${nivel.id}/resultados` };
}

function prioridad(niveles: ResumenNivel[]) {
  return [...niveles].sort((a, b) => {
    return Number(siguientePaso(a).numero) - Number(siguientePaso(b).numero);
  })[0];
}

function NivelPrincipal({ nivel }: { nivel: ResumenNivel }) {
  const paso = siguientePaso(nivel);
  const etapaActual = Number(paso.numero);
  const etapas = ETAPAS.map((etapa) =>
    etapa.numero === 1
      ? { ...etapa, href: `/niveles/${nivel.id}/configurar/asignaturas` }
      : etapa
  );
  const criticas = nivel.severidades.CRITICO;
  const enRiesgo = nivel.severidades.EN_RIESGO;
  return (
    <>
      <RutaProgreso etapas={etapas} actual={etapaActual} className="mb-4" />

      <section aria-labelledby="siguiente-paso" className="relative overflow-hidden rounded-[2rem] border border-border bg-surface p-6 shadow-[0_24px_70px_-42px_rgba(31,20,25,0.38)] sm:p-9">
        <div aria-hidden="true" className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-ua-tint blur-3xl" />
        <div className="relative grid gap-8 lg:grid-cols-[1.35fr_0.9fr] lg:items-end">
        <div>
          <p className="font-mono text-xs font-medium tracking-[0.16em] text-ua">TU SIGUIENTE PASO</p>
          <div className="mt-5 flex items-start gap-4"><span className="font-mono text-5xl font-semibold tracking-[-0.08em] text-ua/30 sm:text-6xl">{paso.numero}</span><div><p className="text-sm text-muted">{nivel.nombre} · R{nivel.reunionNumero} · {FASE_LABEL[nivel.reunionFase as keyof typeof FASE_LABEL]}</p><h1 id="siguiente-paso" className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">{paso.titulo}</h1><p className="mt-3 max-w-lg text-[0.975rem] leading-relaxed text-muted">{paso.ayuda}</p></div></div>
          {etapaActual !== 2 && <Link href={paso.href} className="mt-7 inline-block"><Button size="md">{paso.boton} <span aria-hidden="true">→</span></Button></Link>}
          {nivel.pasoConfiguracion === 5 && <Link href={`/niveles/${nivel.id}`} className="ml-4 mt-4 inline-block text-sm font-medium text-ua underline underline-offset-4">Abrir reunión {nivel.reunionNumero}</Link>}
        </div>
        {etapaActual === 2 ? (
          <div className="rounded-2xl border border-border bg-background/75 p-5 backdrop-blur-sm"><div className="flex items-end justify-between gap-4"><div><p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-2">Voz del equipo</p><p className="mt-2 text-3xl font-semibold tracking-tight">{nivel.docentesQueRespondieron}<span className="text-base font-normal text-muted">/{nivel.docentesEsperados}</span></p></div><span className="text-xs font-medium text-proceso">{nivel.docentesEsperados - nivel.docentesQueRespondieron} pendientes</span></div><div className="mt-4 h-2 overflow-hidden rounded-full bg-border"><div className="h-full rounded-full bg-logrado" style={{ width: `${nivel.docentesEsperados > 0 ? Math.round((nivel.docentesQueRespondieron / nivel.docentesEsperados) * 100) : 0}%` }} /></div><p className="mt-3 text-sm leading-relaxed text-muted">Abre la lista para copiar o reenviar los accesos personales.</p><Link href={paso.href} className="mt-5 inline-block"><Button size="sm">{paso.boton} →</Button></Link></div>
        ) : (
          <div className="rounded-2xl border border-border bg-background/75 p-5 backdrop-blur-sm"><p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-2">En esta reunión</p>{nivel.evaluado ? <><p className="mt-3 text-3xl font-semibold tracking-tight">{criticas + enRiesgo}<span className="ml-1 text-base font-normal text-muted">por fortalecer</span></p><div className="mt-4 flex gap-5 text-sm"><span><b className="font-mono text-incipiente">{criticas}</b> crítico</span><span><b className="font-mono text-proceso">{enRiesgo}</b> en riesgo</span></div></> : <><p className="mt-3 text-3xl font-semibold tracking-tight">{nivel.docentesQueRespondieron} de {nivel.docentes}</p><p className="mt-1 text-sm text-muted">docentes han respondido</p></>}</div>
        )}
      </div>
      </section>

      <details className="group mt-4 rounded-[1.5rem] border border-border bg-surface/68 shadow-[0_18px_50px_-44px_rgba(17,19,24,.38)] backdrop-blur-xl">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 sm:px-6">
          <div>
            <p className="font-mono text-[0.64rem] font-medium uppercase tracking-[0.14em] text-ua">OPCIONAL</p>
            <h2 id="revisar-todo" className="mt-0.5 text-base font-semibold tracking-tight">Revisar otra etapa</h2>
          </div>
          <span className="grid size-9 shrink-0 place-items-center rounded-full border border-border bg-surface text-muted transition-transform group-open:rotate-180" aria-hidden="true">⌄</span>
        </summary>
        <div className="grid gap-2 border-t border-border px-5 py-5 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          {[
            { numero: "01", titulo: "Preparación", apoyo: "Nivel, equipo y competencias", href: `/niveles/${nivel.id}/configurar/asignaturas` },
            { numero: "02", titulo: "Formulario docente", apoyo: "Lo que recibirá el equipo", href: `/evaluar/${nivel.id}` },
            { numero: "03", titulo: "Subir un acta", apoyo: `Acta de la reunión ${nivel.reunionNumero}`, href: `/niveles/${nivel.id}?revision=acta#cargar-acta` },
            { numero: "04", titulo: "Vista de resultados", apoyo: "Ejemplo completo y seguro", href: `/niveles/${nivel.id}/resultados/vista-previa` },
          ].map((acceso) => (
            <Link key={acceso.numero} href={acceso.href} className="group rounded-2xl border border-border bg-surface-muted/55 p-4 transition-all hover:-translate-y-0.5 hover:border-border-strong hover:bg-surface">
              <span className="font-mono text-[0.68rem] font-semibold text-ua">{acceso.numero}</span>
              <span className="mt-5 block text-sm font-semibold">{acceso.titulo}</span>
              <span className="mt-1 flex items-center justify-between gap-2 text-xs text-muted"><span>{acceso.apoyo}</span><span className="transition-transform group-hover:translate-x-0.5" aria-hidden="true">→</span></span>
            </Link>
          ))}
        </div>
      </details>
    </>
  );
}

function NivelCompacto({ nivel }: { nivel: ResumenNivel }) {
  const paso = siguientePaso(nivel);
  return <Link href={paso.href} className="group block"><Card interactive className="flex flex-wrap items-center justify-between gap-4 !p-5"><div><p className="text-xs text-muted-2">R{nivel.reunionNumero} · {FASE_LABEL[nivel.reunionFase as keyof typeof FASE_LABEL]}</p><h2 className="mt-1 text-lg font-medium">{nivel.nombre}</h2><p className="mt-1 text-sm text-muted">{paso.titulo}</p></div><span className="text-sm font-medium text-ua transition-transform group-hover:translate-x-0.5">Continuar →</span></Card></Link>;
}

export default async function NivelesPage() {
  const user = await requireCoordinador();
  const niveles = await resumenNiveles(user.id);
  const principal = niveles.length > 0 ? prioridad(niveles) : null;
  const restantes = niveles.filter((n) => n.id !== principal?.id);
  return <main className="product-page"><header className="mb-7 flex flex-wrap items-end justify-between gap-5"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-ua">Hola, {user.name?.split(" ")[0] ?? ""}</p><h1 className="mt-3 text-4xl font-semibold tracking-[-0.045em] sm:text-5xl">Tu comunidad académica</h1><p className="mt-3 text-base text-muted">Una sola prioridad visible: lo que corresponde hacer ahora.</p></div>{niveles.length > 0 && <NuevoNivelPanel />}</header>{principal ? <><NivelPrincipal nivel={principal} />{restantes.length > 0 && <section className="mt-12" aria-labelledby="otros-niveles"><div className="mb-5 flex items-center justify-between"><h2 id="otros-niveles" className="text-xl font-semibold">Otros niveles</h2><span className="font-mono text-xs text-muted">{restantes.length}</span></div><div className="grid gap-4 md:grid-cols-2">{restantes.map((n) => <NivelCompacto key={n.id} nivel={n} />)}</div></section>}</> : <Card className="flex flex-col items-start gap-6 !rounded-[2rem] !p-8 sm:!p-12"><p className="font-mono text-xs font-medium tracking-[0.16em] text-ua">PRIMER PASO</p><div><h2 className="text-3xl font-semibold tracking-[-0.04em]">Crea el nivel que vas a acompañar</h2><p className="mt-3 max-w-xl text-base leading-relaxed text-muted">Elige la jornada y el nivel. Las asignaturas, competencias y reuniones se cargarán automáticamente.</p></div><NuevoNivelPanel abiertoPorDefecto /></Card>}</main>;
}

export const dynamic = "force-dynamic";
