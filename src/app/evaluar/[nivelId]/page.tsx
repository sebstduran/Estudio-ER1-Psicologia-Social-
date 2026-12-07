import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import type { ReactNode } from "react";
import { prisma } from "@/lib/prisma";
import { Button, Card } from "@/components/ui";
import { guardarEvaluacion } from "@/lib/actions/evaluar";
import { FormularioPulso } from "./formulario-pulso";
import { auth } from "@/lib/auth";
import { crearAccesoDocente, verificarAccesoDocente } from "@/lib/acceso-docente";

const CICLO_LABEL = {
  INICIAL: "Ciclo Inicial",
  INTERMEDIO: "Ciclo Intermedio",
  FINAL: "Ciclo Avanzado",
} as const;

const FASE_LABEL = {
  BASE: "Línea base",
  SEGUIMIENTO: "Seguimiento",
  CIERRE: "Cierre comparativo",
} as const;

type NivelLogroGuardado = "LOGRADO" | "EN_PROCESO" | "INCIPIENTE" | "NO_TRABAJADO";

/**
 * Traduce una respuesta antigua por indicadores al nuevo pulso único. Las
 * reuniones anteriores conservan todo su detalle; esto solo permite editar la
 * reunión actual sin obligar a responder de nuevo desde cero.
 */
function pulsoPrevio(
  evaluaciones: Array<{ nivelLogro: NivelLogroGuardado; esPulso: boolean }>
): NivelLogroGuardado | undefined {
  const pulso = evaluaciones.find((evaluacion) => evaluacion.esPulso);
  if (pulso) return pulso.nivelLogro;
  if (evaluaciones.length === 0) return undefined;

  const juicios = evaluaciones.filter((evaluacion) => evaluacion.nivelLogro !== "NO_TRABAJADO");
  if (juicios.length === 0) return "NO_TRABAJADO";
  const score =
    juicios.reduce(
      (total, evaluacion) =>
        total + (evaluacion.nivelLogro === "LOGRADO" ? 1 : evaluacion.nivelLogro === "EN_PROCESO" ? 0.5 : 0),
      0
    ) / juicios.length;
  if (score >= 0.7) return "LOGRADO";
  if (score >= 0.4) return "EN_PROCESO";
  return "INCIPIENTE";
}

function ErrorBanner({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <p className="rounded-[7px] border border-incipiente-line bg-incipiente-tint px-3.5 py-2.5 text-[0.8125rem] text-incipiente">
      {error}
    </p>
  );
}

function Stepper({ step }: { step: 1 | 2 | 3 }) {
  const steps = ["Tu nombre", "Tu asignatura", "Responde"];
  return (
    <div className="surface-glass mb-8 grid grid-cols-3 gap-1.5 rounded-2xl p-2 text-xs text-muted-2 shadow-[0_24px_60px_-46px_rgba(17,19,24,.5)]">
      {steps.map((label, i) => {
        const n = (i + 1) as 1 | 2 | 3;
        const active = n === step;
        const done = n < step;
        return (
          <div key={label} className={`flex min-w-0 items-center gap-2 rounded-xl px-2.5 py-2.5 sm:px-3 ${active ? "bg-foreground text-surface shadow-sm" : ""}`}>
            <span
              className={`grid h-[18px] w-[18px] place-items-center rounded-md font-mono text-[0.625rem] font-medium ${
                active
                  ? "bg-white/14 text-current"
                  : done
                    ? "border border-logrado-line bg-logrado-tint text-logrado"
                    : "bg-surface-hover text-muted-2"
              }`}
            >
              {done ? "✓" : n}
            </span>
            <span className={`truncate ${active ? "font-medium text-current" : ""}`}>{label}</span>
          </div>
        );
      })}
    </div>
  );
}

function MarcoDocente({
  nivel,
  ciclo,
  trimestre,
  reunion,
  step,
  children,
}: {
  nivel: string;
  ciclo: string;
  trimestre: string;
  reunion: string | null;
  step: 1 | 2 | 3;
  children: ReactNode;
}) {
  const compacto = step === 3;

  return (
    <main className="assessment-page min-h-screen pb-16">
      <header className="relative overflow-hidden bg-[#12141a] text-white">
        <div aria-hidden="true" className="absolute -right-32 -top-40 h-[30rem] w-[30rem] rounded-full bg-ua/35 blur-3xl" />
        <div aria-hidden="true" className="absolute -bottom-36 left-[18%] h-72 w-72 rounded-full bg-[#167b75]/20 blur-3xl" />
        <div className={`relative mx-auto max-w-5xl px-5 sm:px-6 ${compacto ? "py-4 sm:py-5" : "pb-20 pt-7 sm:pb-24 sm:pt-9"}`}>
          <div className="flex items-center justify-between gap-5">
            <Link href="/" className="inline-flex min-w-0 items-center gap-2.5 text-sm font-medium text-white/78">
              <span className={`grid shrink-0 place-items-center bg-white shadow-lg ${compacto ? "h-9 w-9 rounded-xl" : "h-10 w-10 rounded-2xl"}`}><Image src="/logo-ua.png" alt="" width={29} height={23} className="h-auto w-7" /></span>
              <span className={compacto ? "hidden sm:inline" : ""}>Comunidades Académicas</span>
            </Link>
            {compacto && (
              <div className="min-w-0 text-right">
                <p className="truncate text-sm font-medium text-white/84">{nivel}</p>
                <p className="mt-0.5 text-[0.68rem] text-white/42">{reunion ?? `${ciclo} · ${trimestre}`}</p>
              </div>
            )}
          </div>
          {!compacto && (
            <div className="mt-14 flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="font-mono text-[.65rem] font-medium uppercase tracking-[.16em] text-[#f0a4b2]">{ciclo} · {trimestre}</p>
                <h1 className="mt-3 text-4xl font-semibold tracking-[-.05em] sm:text-5xl">{nivel}</h1>
                <p className="mt-3 text-sm text-white/48">Tu observación profesional se integra al análisis del nivel.</p>
              </div>
              {reunion && <span className="liquid-glass rounded-full px-4 py-2 text-xs text-white/72">{reunion}</span>}
            </div>
          )}
        </div>
      </header>
      <div className={`relative mx-auto ${compacto ? "max-w-4xl px-4 pt-5 sm:px-6" : "-mt-8 max-w-5xl px-6"}`}>
        {!compacto && <Stepper step={step} />}
        {children}
      </div>
    </main>
  );
}

export default async function EvaluarPage({
  params,
  searchParams,
}: PageProps<"/evaluar/[nivelId]">) {
  const { nivelId } = await params;
  const sp = await searchParams;

  const get = (key: string) => {
    const v = sp[key];
    return typeof v === "string" ? v : undefined;
  };
  const error = get("error");
  const tokenAcceso = get("acceso");
  const asignaturaId = get("asignatura");
  const guardado = get("guardado") === "1";
  const session = await auth();

  const nivel = await prisma.nivel.findUnique({
    where: { id: nivelId },
    include: {
      asignaturas: { orderBy: { nombre: "asc" } },
      docentes: {
        orderBy: { nombre: "asc" },
        include: { asignaturas: { include: { asignatura: { include: { mapeos: { select: { competenciaId: true } } } } } } },
      },
      reuniones: { orderBy: { numero: "asc" } },
    },
  });
  if (!nivel) notFound();

  const reunionActual = nivel.reuniones.find((r) => r.numero === nivel.reunionActualNumero);
  const acceso = verificarAccesoDocente(tokenAcceso);
  const accesoVigente =
    acceso?.nivelId === nivel.id && acceso.reunionId === reunionActual?.id ? acceso : null;
  const docente = accesoVigente
    ? nivel.docentes.find((item) => item.id === accesoVigente.docenteId) ?? null
    : null;
  const rutaDocente = tokenAcceso
    ? `/evaluar/${nivel.id}?acceso=${encodeURIComponent(tokenAcceso)}`
    : `/evaluar/${nivel.id}`;

  const reunionTexto = reunionActual
    ? `Reunión ${reunionActual.numero} · ${FASE_LABEL[reunionActual.fase]}`
    : null;

  // La lista de nombres solo es una vista de coordinación. Quien recibe un
  // enlace personal entra directamente a sus asignaturas y no ve al equipo.
  if (!docente) {
    if (session?.user?.id !== nivel.coordinadorId) {
      return (
        <MarcoDocente nivel={nivel.nombre} ciclo={CICLO_LABEL[nivel.cicloTipo]} trimestre={nivel.trimestre} reunion={reunionTexto} step={1}>
          <Card className="animate-fade-in !rounded-[2rem] !p-7 sm:!p-9">
            <p className="font-mono text-[.64rem] font-medium uppercase tracking-[.14em] text-ua">ACCESO DOCENTE</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">Necesitas tu enlace personal</h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
              Pide a quien coordina que vuelva a enviártelo. No necesitas crear una cuenta ni usar contraseña.
            </p>
            <Link href="/" className="mt-6 inline-block"><Button variant="secondary">Volver al inicio</Button></Link>
          </Card>
        </MarcoDocente>
      );
    }

    return (
      <MarcoDocente nivel={nivel.nombre} ciclo={CICLO_LABEL[nivel.cicloTipo]} trimestre={nivel.trimestre} reunion={reunionTexto} step={1}>
        <Card className="animate-fade-in !rounded-[2rem] !p-7 sm:!p-9">
          <p className="font-mono text-[.64rem] font-medium uppercase tracking-[.14em] text-ua">PASO 1 · IDENTIFICARTE</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight">Vista previa de coordinación</h2>
          <p className="mb-6 mt-2 text-sm leading-relaxed text-muted">Elige una persona para comprobar su recorrido. Los enlaces enviados al equipo entran directamente aquí.</p>
          <ErrorBanner error={error} />
          <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
            {nivel.docentes.map((persona) => (
              <Link
                key={persona.id}
                href={reunionActual ? `/evaluar/${nivel.id}?acceso=${encodeURIComponent(crearAccesoDocente({ nivelId: nivel.id, docenteId: persona.id, reunionId: reunionActual.id }))}` : `/evaluar/${nivel.id}`}
              className="group rounded-2xl border border-border bg-surface/72 p-4 shadow-[0_12px_30px_-26px_rgba(17,19,24,.4)] transition-all hover:-translate-y-0.5 hover:border-ua/35 hover:bg-surface"
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="font-medium">{persona.nombre}</span>
                  <span className="text-ua transition-transform group-hover:translate-x-0.5" aria-hidden="true">→</span>
                </span>
                <span className="mt-1.5 block text-xs leading-relaxed text-muted">
                  {persona.asignaturas.map((item) => item.asignatura.nombre).join(" · ") || "Sin asignatura asignada"}
                </span>
              </Link>
            ))}
            {nivel.docentes.length === 0 && (
              <p className="text-sm text-muted sm:col-span-2">La coordinación todavía no ha agregado docentes a este nivel.</p>
            )}
          </div>
        </Card>
      </MarcoDocente>
    );
  }

  // ── Paso 2: elegir asignatura ──────────────────────────────────
  const asignaturasDelDocente = docente.asignaturas.map((item) => item.asignatura)
    .filter((item) => item.mapeos.length > 0);
  const respuestasGuardadas = reunionActual && (!asignaturaId || guardado)
    ? await prisma.evaluacion.findMany({
        where: { reunionId: reunionActual.id, docenteId: docente.id },
        select: { asignaturaId: true, competenciaId: true },
        distinct: ["asignaturaId", "competenciaId"],
      })
    : [];
  const clavesGuardadas = new Set(respuestasGuardadas.map(({ asignaturaId, competenciaId }) => `${asignaturaId}:${competenciaId}`));
  const respondida = (item: (typeof asignaturasDelDocente)[number]) =>
    item.mapeos.every(({ competenciaId }) => clavesGuardadas.has(`${item.id}:${competenciaId}`));
  const asignatura = asignaturaId
    ? asignaturasDelDocente.find((item) => item.id === asignaturaId)
    : !guardado && asignaturasDelDocente.length === 1 ? asignaturasDelDocente[0] : undefined;

  if (!asignatura) {
    const faltan = asignaturasDelDocente.filter((item) => !respondida(item)).length;

    return (
      <MarcoDocente nivel={nivel.nombre} ciclo={CICLO_LABEL[nivel.cicloTipo]} trimestre={nivel.trimestre} reunion={reunionTexto} step={2}>
        <Card className="animate-fade-in !rounded-[2rem] !p-7 sm:!p-9">
          <p className="font-mono text-[.64rem] font-medium uppercase tracking-[.14em] text-ua">PASO 2 · TU ASIGNATURA</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight">{guardado && faltan === 0 ? "Terminaste. ¡Gracias!" : `Hola, ${docente.nombre}`}</h2>
          {!guardado && asignaturasDelDocente.length > 0 && <p className="mb-5 mt-2 text-sm text-muted">Elige la asignatura que vas a evaluar.</p>}

        <ErrorBanner error={error} />
        {guardado && (
          <p role="status" className="mb-4 mt-4 rounded-xl border border-logrado/30 bg-logrado-tint px-4 py-2.5 text-sm text-logrado">
            {faltan === 0 ? "Tu evaluación quedó guardada. Ya puedes cerrar esta página." : `Evaluación guardada. ${faltan === 1 ? "Te queda una asignatura por responder." : `Te quedan ${faltan} asignaturas por responder.`}`}
          </p>
        )}

        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {asignaturasDelDocente.toSorted((a, b) => Number(respondida(a)) - Number(respondida(b))).map((a) => (
            <Link
              key={a.id}
              href={`${rutaDocente}&asignatura=${a.id}`}
            >
              <Card interactive className="group !p-5 text-sm font-medium">
                <span className="flex items-center justify-between gap-4">{a.nombre}<span className="text-xs text-ua">{respondida(a) ? "Editar respuesta" : "Responder →"}</span></span>
              </Card>
            </Link>
          ))}
          {asignaturasDelDocente.length === 0 && (
            <Card className="text-sm text-muted sm:col-span-2">
              Aún no tienes una asignatura asignada en este nivel. Escríbele a quien coordina
              para que la agregue antes de responder.
            </Card>
          )}
        </div>
        </Card>
      </MarcoDocente>
    );
  }

  // ── Paso 3: rúbrica por competencia tributada ──────────────────
  const mapeos = await prisma.mapeoAsignaturaCompetencia.findMany({
    where: { asignaturaId: asignatura.id },
    include: {
      competencia: {
        include: { componenteEpg: true, indicadores: { orderBy: { orden: "asc" } } },
      },
    },
  });

  const competenciasTributadas = mapeos
    .slice()
    .sort((a, b) =>
      a.tipo === b.tipo ? a.competencia.orden - b.competencia.orden : a.tipo === "DIRECTA" ? -1 : 1
    );

  const evaluacionesPrevias = reunionActual
    ? await prisma.evaluacion.findMany({
        where: { reunionId: reunionActual.id, docenteId: docente.id, asignaturaId: asignatura.id },
      })
    : [];
  const previaPorIndicador = new Map(evaluacionesPrevias.map((e) => [e.indicadorId, e]));

  const percepcionPrevia = reunionActual
    ? await prisma.percepcion.findUnique({
        where: {
          reunionId_docenteId_asignaturaId: {
            reunionId: reunionActual.id,
            docenteId: docente.id,
            asignaturaId: asignatura.id,
          },
        },
      })
    : null;

  const guardarAction = guardarEvaluacion.bind(null, nivel.id, tokenAcceso ?? "", asignatura.id);

  return (
    <MarcoDocente nivel={nivel.nombre} ciclo={CICLO_LABEL[nivel.cicloTipo]} trimestre={nivel.trimestre} reunion={reunionTexto} step={3}>
      <div className="surface-glass mb-4 flex items-center justify-between gap-4 rounded-2xl px-4 py-3.5 sm:px-5">
        <div>
          <p className="font-mono text-[.6rem] font-medium uppercase tracking-[.13em] text-ua">RESPONDIENDO COMO {docente.nombre}</p>
          <p className="mt-1 text-base font-semibold">{asignatura.nombre}</p>
          <p className="mt-1 text-xs text-muted">{competenciasTributadas.length} {competenciasTributadas.length === 1 ? "decisión breve" : "decisiones breves"} · una competencia a la vez</p>
        </div>
        {asignaturasDelDocente.length > 1 && (
          <Link
            href={rutaDocente}
            className="shrink-0 rounded-full border border-border bg-surface px-3.5 py-2 text-xs font-medium text-muted transition-colors hover:border-border-strong hover:text-foreground"
          >
            Cambiar
          </Link>
        )}
      </div>

      <ErrorBanner error={error} />

      {competenciasTributadas.length === 0 ? (
        <Card className="text-sm text-muted">
          Esta asignatura todavía no tributa a ninguna competencia. Pide al coordinador que
          complete el mapeo en la configuración del nivel.
        </Card>
      ) : (
        <FormularioPulso
          action={guardarAction}
          competencias={competenciasTributadas.map(({ competencia }) => ({
            id: competencia.id,
            codigo: competencia.codigo,
            nombre: competencia.nombre,
            descriptor: competencia.descriptor,
            componente: competencia.componenteEpg.nombre,
            nivelLogro: pulsoPrevio(
              evaluacionesPrevias.filter((evaluacion) => evaluacion.competenciaId === competencia.id)
            ),
            indicadores: competencia.indicadores.map((indicador) => {
              const previa = previaPorIndicador.get(indicador.id);
              return {
                id: indicador.id,
                texto: indicador.texto,
                esFoco: previa?.esFoco ?? false,
              };
            }),
          }))}
          dificultadPrevia={percepcionPrevia?.dificultad ?? undefined}
          sugerenciaPrevia={percepcionPrevia?.sugerencia ?? undefined}
        />
      )}
    </MarcoDocente>
  );
}
