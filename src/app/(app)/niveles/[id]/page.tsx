import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireCoordinador } from "@/lib/require-coordinador";
import { Button, CLASE_ROTULO, Eyebrow } from "@/components/ui";
import { avanceDocente, coberturaReunion, indexarRespuestas } from "@/lib/avance-reunion";
import { actualizarReunionActual } from "@/lib/actions/niveles";
import { subirActaCoordinador } from "@/lib/actions/actas";
import { EnlaceDocentes } from "./enlace-docentes";
import { crearAccesoDocente } from "@/lib/acceso-docente";

const MODALIDAD_LABEL = { DIURNO: "Diurno", VESPERTINO_TECH: "Vespertino" } as const;

const FASE_LABEL = {
  BASE: "Línea base",
  SEGUIMIENTO: "Seguimiento",
  CIERRE: "Cierre comparativo",
} as const;

function plural(n: number, singular: string, plural_: string) {
  return `${n} ${n === 1 ? singular : plural_}`;
}

/**
 * La pantalla del nivel ya configurado: en qué reunión vamos, el enlace para
 * los docentes y el acta.
 *
 * Si la configuración está a medias, esta pantalla no se muestra: manda al paso
 * que falta. Antes ofrecía los cuatro pasos a la vez y quien entraba se quedaba
 * parado sin saber por dónde empezar.
 */
export default async function NivelPage({ params, searchParams }: PageProps<"/niveles/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const aviso = typeof sp.error === "string" ? sp.error : undefined;
  const actaSubida = sp.acta === "1";
  const revisarRespuestas = sp.ver === "respuestas";

  const user = await requireCoordinador();

  const nivel = await prisma.nivel.findFirst({
    where: { id, coordinadorId: user.id },
    include: {
      asignaturas: { select: { id: true, _count: { select: { mapeos: true } } } },
      competencias: { select: { id: true } },
      docentes: {
        orderBy: { nombre: "asc" },
        select: {
          id: true,
          nombre: true,
          asignaturas: { select: { asignaturaId: true, asignatura: { select: { nombre: true, mapeos: { select: { competenciaId: true } } } } } },
        },
      },
      reuniones: {
        orderBy: { numero: "asc" },
        include: {
          evaluaciones: { select: { docenteId: true, asignaturaId: true, competenciaId: true } },
          _count: { select: { actas: true } },
        },
      },
    },
  });
  if (!nivel) notFound();

  const totalMapeos = nivel.asignaturas.reduce((n, a) => n + a._count.mapeos, 0);

  if (nivel.competencias.length === 0) redirect(`/niveles/${id}/configurar/competencias`);
  if (nivel.asignaturas.length === 0) redirect(`/niveles/${id}/configurar/asignaturas`);
  if (nivel.docentes.length === 0) redirect(`/niveles/${id}/configurar/docentes`);
  if (totalMapeos === 0) redirect(`/niveles/${id}/configurar/vinculos`);

  const reunionActual = nivel.reuniones.find((r) => r.numero === nivel.reunionActualNumero);
  const actas = reunionActual
    ? await prisma.acta.findMany({
        where: { reunionId: reunionActual.id },
        orderBy: { createdAt: "desc" },
      })
    : [];
  const avanceDe = (evaluaciones: NonNullable<typeof reunionActual>["evaluaciones"]) => {
    const respuestas = indexarRespuestas(evaluaciones);
    return nivel.docentes.map((docente) => ({
      docente,
      ...avanceDocente(docente.asignaturas.map(({ asignaturaId, asignatura }) => ({
        asignaturaId,
        competenciaIds: asignatura.mapeos.map(({ competenciaId }) => competenciaId),
      })), respuestas.get(docente.id)),
    }));
  };
  const participacion = avanceDe(reunionActual?.evaluaciones ?? []);
  const { esperados: docentesEsperados, completos: docentesQueRespondieron } = coberturaReunion(participacion);
  const esCierre = reunionActual?.fase === "CIERRE";
  const hayRespuestas = Boolean(reunionActual?.evaluaciones.length);
  const hayActa = actas.length > 0;
  const respuestasCompletas = docentesEsperados > 0 && docentesQueRespondieron >= docentesEsperados;
  const respuestasPendientes = Math.max(0, docentesEsperados - docentesQueRespondieron);
  const resultadosDisponibles = hayRespuestas && hayActa;
  const abrirRespuestas = revisarRespuestas || (!hayRespuestas && docentesEsperados > 0);
  const enlacesDocentes = reunionActual
    ? participacion.map(({ docente, esperadas, respondidas, completo }) => ({
        id: docente.id,
        nombre: docente.nombre,
        asignaturas: docente.asignaturas.map((item) => item.asignatura.nombre),
        respondio: completo,
        parcial: !completo && respondidas > 0,
        habilitado: esperadas > 0,
        token: crearAccesoDocente({
          nivelId: nivel.id,
          docenteId: docente.id,
          reunionId: reunionActual.id,
        }),
      }))
    : [];

  const ruta = `/niveles/${nivel.id}`;
  const enlaceRespuestas = `${ruta}?ver=respuestas#respuestas-docentes`;
  const proximoPaso = resultadosDisponibles
    ? { titulo: esCierre ? "Revisa el cierre del período" : "Revisa los resultados", enlace: `${ruta}/resultados`, boton: esCierre ? "Ver cierre del período" : "Ver resultados" }
    : docentesEsperados === 0
      ? { titulo: "Asigna las asignaturas al equipo", enlace: `${ruta}/configurar/docentes`, boton: "Editar equipo" }
      : hayRespuestas
        ? { titulo: "Sube el acta de la reunión", enlace: "#cargar-acta", boton: "Subir acta" }
        : { titulo: "Comparte los enlaces docentes", enlace: enlaceRespuestas, boton: "Copiar enlaces" };

  return (
    <div className="product-page !max-w-6xl">
      <section className="product-hero mb-5 flex flex-wrap items-end justify-between gap-7">
        <div className="relative z-10">
        <Eyebrow className="!text-white/45">Comunidad académica</Eyebrow>
        <h1 className="mt-2 text-4xl font-semibold tracking-[-.05em] sm:text-5xl">{nivel.nombre}</h1>
        <p className="mt-3 text-sm text-white/52">
          {MODALIDAD_LABEL[nivel.modalidad]} · {nivel.trimestre} ·{" "}
          {plural(nivel.reuniones.length, "reunión", "reuniones")}
        </p>
        </div>
        {reunionActual && <span className="relative z-10 rounded-full border border-white/16 bg-white/[.07] px-4 py-2.5 text-xs font-medium text-white/72">R{reunionActual.numero} · {FASE_LABEL[reunionActual.fase]}</span>}
      </section>

      {aviso && (
        <p className="mb-5 rounded-[7px] border border-incipiente-line bg-incipiente-tint px-3.5 py-2.5 text-[0.8125rem] text-incipiente">
          {aviso}
        </p>
      )}
      {actaSubida && (
        <p className="mb-5 rounded-[7px] border border-logrado-line bg-logrado-tint px-3.5 py-2.5 text-[0.8125rem] text-logrado">
          Acta subida.
        </p>
      )}

      <section className="mb-5 rounded-[2rem] border border-border bg-surface p-6 sm:p-8" aria-labelledby="siguiente-paso">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><Eyebrow>Siguiente paso</Eyebrow><h2 id="siguiente-paso" className="mt-2 text-3xl font-semibold tracking-tight">{proximoPaso.titulo}</h2></div>
          <Link href={proximoPaso.enlace}><Button>{proximoPaso.boton} →</Button></Link>
        </div>
        <ul className="mt-5 grid gap-2 border-t border-border pt-4 text-sm sm:grid-cols-3">
          <li><Link href={enlaceRespuestas} className="font-medium text-ua">Enlaces docentes</Link><p className="mt-1 text-xs text-muted">{docentesQueRespondieron} de {docentesEsperados} completaron</p></li>
          <li><a href="#cargar-acta" className="font-medium text-ua">Acta de la reunión</a><p className="mt-1 text-xs text-muted">{hayActa ? "Acta subida" : "Por subir"}</p></li>
          <li><p className="font-medium">Resultados</p><p className="mt-1 text-xs text-muted">{resultadosDisponibles ? (respuestasCompletas ? "Disponibles" : "Preliminares") : hayActa ? "Esperando respuestas" : hayRespuestas ? "Falta el acta" : "Requieren acta y respuestas"}</p></li>
        </ul>
        <Link className="mt-4 inline-block text-xs font-medium text-muted underline underline-offset-4" href={`${ruta}/configurar/asignaturas`}>Editar nivel y equipo</Link>
      </section>

      <details id="reuniones" open={sp.ver === "reuniones"} className="group mb-5 scroll-mt-24 rounded-[1.35rem] border border-border bg-surface/72 backdrop-blur-xl">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className={CLASE_ROTULO}>REUNIÓN ACTUAL</p>
            <p className="mt-1 truncate text-sm font-semibold">R{reunionActual?.numero} · {reunionActual ? FASE_LABEL[reunionActual.fase] : ""}</p>
          </div>
          <span className="flex shrink-0 items-center gap-2 text-xs font-medium text-muted">Cambiar reunión <i className="not-italic transition-transform group-open:rotate-180" aria-hidden="true">⌄</i></span>
        </summary>
        <div className="grid gap-2 border-t border-border p-4 sm:grid-cols-2 lg:grid-cols-4">
          {nivel.reuniones.map((r) => {
            const activa = r.numero === nivel.reunionActualNumero;
            const respondieron = coberturaReunion(avanceDe(r.evaluaciones)).completos;
            const tieneDatos = r.evaluaciones.length > 0;
            const tieneActa = r._count.actas > 0;
            const action = async () => {
              "use server";
              await actualizarReunionActual(nivel.id, r.numero);
            };
            return (
              <form action={action} key={r.id}>
                <button
                  disabled={activa}
                  className={`w-full rounded-2xl border p-4 text-left transition-all ${
                    activa
                      ? "border-transparent bg-[#12141b] text-white shadow-lg"
                      : "border-border bg-surface-muted/55 text-foreground hover:-translate-y-0.5 hover:border-border-strong"
                  }`}
                >
                  <span className="flex items-center justify-between"><b className="font-mono text-lg">R{r.numero}</b><i className={`h-2 w-2 rounded-full ${tieneActa ? "bg-logrado" : tieneDatos ? "bg-proceso" : "bg-border-strong"}`} /></span>
                  <span className="mt-1 block text-xs opacity-65">{FASE_LABEL[r.fase]}</span>
                  <span className="mt-3 block text-[0.68rem] opacity-55">{tieneDatos ? `${respondieron}/${docentesEsperados} docentes` : "Sin respuestas"} · {tieneActa ? "Acta lista" : "Sin acta"}</span>
                </button>
              </form>
            );
          })}
        </div>
      </details>

      <details key={String(abrirRespuestas)} id="respuestas-docentes" open={abrirRespuestas} className="group mb-5 scroll-mt-24 rounded-[2rem] border border-border bg-surface shadow-[0_24px_70px_-52px_rgba(17,19,24,.42)]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 sm:px-9 sm:py-6">
          <div className="min-w-0">
            <h2 className="text-2xl font-semibold tracking-[-.035em]">Enlaces y respuestas</h2>
            <p className="mt-1 text-sm text-muted">
              {docentesEsperados === 0 ? "Primero asigna una asignatura vinculada a competencias." : respuestasCompletas ? "Todo el equipo con preguntas respondió." : `${docentesQueRespondieron} de ${docentesEsperados} respondieron · faltan ${respuestasPendientes}.`}
            </p>
          </div>
          <span className={`grid size-10 shrink-0 place-items-center rounded-full border transition-transform group-open:rotate-180 ${respuestasCompletas ? "border-logrado-line bg-logrado-tint text-logrado" : "border-proceso-line bg-proceso-tint text-proceso"}`} aria-hidden="true">⌄</span>
        </summary>
        <div className="border-t border-border px-6 py-6 sm:px-9 sm:py-8">
          <EnlaceDocentes nivelId={nivel.id} enlaces={enlacesDocentes} />
        </div>
      </details>

      {reunionActual && (
        <section id="cargar-acta" className="mb-5 scroll-mt-24 rounded-[2rem] border border-border bg-surface p-6 shadow-[0_24px_70px_-52px_rgba(17,19,24,.42)] sm:p-9">
          <h2 className="text-2xl font-semibold tracking-[-.04em]">Acta de la reunión {reunionActual.numero}</h2>
          {hayActa ? <p className="mt-2 break-words text-sm text-muted">Acta subida: {actas[0].nombreArchivo}</p> : <>
          <p className="mt-2 text-sm text-muted">Puedes subirla mientras el equipo responde.</p>
          <form action={subirActaCoordinador.bind(null, nivel.id, reunionActual.id)} className="mt-4 flex flex-col gap-4 rounded-2xl border border-dashed border-border-strong bg-surface-muted p-4 sm:flex-row sm:items-center">
            <input aria-label="Archivo del acta" type="file" name="archivo" accept=".pdf,.txt,.png,.jpg,.jpeg,.webp" required className="min-w-0 flex-1 text-[0.8125rem] text-muted file:mr-3 file:rounded-full file:border file:border-border-strong file:bg-surface file:px-3.5 file:py-2 file:text-xs file:font-medium file:text-foreground" />
            <Button type="submit">Subir acta de R{reunionActual.numero}</Button>
          </form></>}
        </section>
      )}

      <details className="group rounded-[1.35rem] border border-border bg-surface/68 backdrop-blur-xl">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 sm:px-6">
          <div><p className={CLASE_ROTULO}>OPCIONAL</p><h2 id="accesos-revision" className="mt-0.5 text-base font-semibold">Revisar otra parte</h2></div>
          <span className="grid size-9 shrink-0 place-items-center rounded-full border border-border bg-surface text-muted transition-transform group-open:rotate-180" aria-hidden="true">⌄</span>
        </summary>
        <div className="grid gap-2 border-t border-border p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Link href={`/niveles/${nivel.id}/configurar/asignaturas`} className="rounded-2xl border border-border bg-surface-muted/60 p-4 transition-colors hover:border-border-strong hover:bg-surface"><span className="font-mono text-[0.65rem] text-ua">01</span><b className="mt-3 block text-sm">Configuración</b><span className="mt-1 block text-xs text-muted">Nivel, equipo y competencias</span></Link>
          <Link href={`/evaluar/${nivel.id}`} className="rounded-2xl border border-border bg-surface-muted/60 p-4 transition-colors hover:border-border-strong hover:bg-surface"><span className="font-mono text-[0.65rem] text-ua">02</span><b className="mt-3 block text-sm">Formulario docente</b><span className="mt-1 block text-xs text-muted">Ver lo que responderán</span></Link>
          <Link href={`/niveles/${nivel.id}?revision=acta#cargar-acta`} className="rounded-2xl border border-border bg-surface-muted/60 p-4 transition-colors hover:border-border-strong hover:bg-surface"><span className="font-mono text-[0.65rem] text-ua">03</span><b className="mt-3 block text-sm">Carga de acta</b><span className="mt-1 block text-xs text-muted">Abrir la carga de esta reunión</span></Link>
          <Link href={`/niveles/${nivel.id}/resultados/vista-previa`} className="rounded-2xl border border-border bg-surface-muted/60 p-4 transition-colors hover:border-border-strong hover:bg-surface"><span className="font-mono text-[0.65rem] text-ua">04</span><b className="mt-3 block text-sm">Resultados</b><span className="mt-1 block text-xs text-muted">Ver una demostración completa</span></Link>
        </div>
      </details>

    </div>
  );
}
