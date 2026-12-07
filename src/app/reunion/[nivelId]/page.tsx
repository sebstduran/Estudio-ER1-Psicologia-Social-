import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import type { CSSProperties } from "react";
import { requireCoordinador } from "@/lib/require-coordinador";
import { compararConLineaBase, construirDiagnostico, leerPrioridad, lecturaDelNivel, type CompetenciaDiagnostico } from "@/lib/diagnostico";
import { coberturaReunion } from "@/lib/avance-reunion";
import { informeVigente } from "@/lib/actions/informe";
import { acuerdosDelNivel } from "@/lib/actions/acuerdos";
import { prisma } from "@/lib/prisma";
import type { TipoInforme } from "@/lib/ai/informe";
import { AcuerdoForm } from "../../(app)/niveles/[id]/resultados/acuerdo-form";
import { NavegacionPresentacion } from "./navegacion-presentacion";

/**
 * Modo reunión: el análisis conducido, para proyectar en Teams.
 *
 * Vive fuera del grupo (app) a propósito, así no arrastra la barra superior:
 * al compartir pantalla no debe verse nada que no sea el contenido.
 *
 * Decisiones tomadas por el medio, no por gusto. Teams reescala y comprime la
 * pantalla compartida: los grises suaves se vuelven barro y la letra de trabajo
 * se pierde. Por eso tipografía grande, contraste alto y fondo claro — el fondo
 * oscuro se ve mejor pero la compresión degrada justo los colores de severidad,
 * que aquí significan crítico, en riesgo y logrado.
 *
 * Una idea por pantalla. Quien mira desde su casa en una ventana de Teams no
 * puede leer un tablero; puede leer una afirmación.
 */

const ESPERADO = 70;

const PASOS = [
  "como-vamos",
  "trayectoria",
  "que-falta",
  "por-donde",
  "el-equipo",
  "que-proponemos",
  "acuerdos",
] as const;
type Paso = (typeof PASOS)[number];

const TITULO: Record<Paso, string> = {
  "como-vamos": "Cómo vamos",
  trayectoria: "Qué cambió",
  "que-falta": "Qué falta",
  "por-donde": "Por dónde partir",
  "el-equipo": "Qué dice el equipo",
  "que-proponemos": "Qué proponemos",
  acuerdos: "Los acuerdos",
};

type PuntoPeriodo = {
  numero: number;
  fase: string;
  score: number | null;
};

function RutaReuniones({ puntos, actual }: { puntos: PuntoPeriodo[]; actual: number }) {
  return (
    <ol className="grid min-w-[250px] gap-1.5" style={{ gridTemplateColumns: `repeat(${puntos.length}, minmax(0, 1fr))` }} aria-label={`Reunión ${actual} de ${puntos.length}`}>
      {puntos.map((punto) => {
        const activa = punto.numero === actual;
        const pasada = punto.numero < actual;
        return (
          <li key={punto.numero} className={`rounded-xl border px-2.5 py-2 text-center transition-colors ${activa ? "border-[#111318] bg-[#111318] text-white" : pasada ? "border-logrado-line bg-logrado-tint text-logrado" : "border-border bg-surface-muted text-muted-2"}`}>
            <span className="block font-mono text-xs font-semibold">R{punto.numero}</span>
            <span className="mt-0.5 hidden text-[0.58rem] uppercase tracking-[.08em] sm:block">{punto.fase === "BASE" ? "Partida" : punto.fase === "CIERRE" ? "Cierre" : "Seguimiento"}</span>
          </li>
        );
      })}
    </ol>
  );
}

function TrayectoriaPeriodo({
  puntos,
  periodo,
}: {
  puntos: PuntoPeriodo[];
  periodo: string;
}) {
  const conDatos = puntos.map((punto, indice) => ({ ...punto, indice })).filter((punto) => punto.score !== null);
  if (conDatos.length === 0) return null;

  const W = 760;
  const H = 170;
  const L = 48;
  const R = 24;
  const T = 16;
  const B = 28;
  const x = (indice: number) => L + (indice / Math.max(1, puntos.length - 1)) * (W - L - R);
  const y = (score: number) => T + ((100 - score) / 100) * (H - T - B);
  const linea = conDatos.map((punto, indice) => `${indice === 0 ? "M" : "L"} ${x(punto.indice)} ${y(punto.score!)}`).join(" ");
  const ultimo = conDatos[conDatos.length - 1];
  const primero = conDatos[0];
  const area = conDatos.length > 1 ? `${linea} L ${x(ultimo.indice)} ${H - B} L ${x(primero.indice)} ${H - B} Z` : "";

  return (
    <div className="meeting-chart rounded-[2rem] border border-border bg-surface p-4 shadow-[0_28px_80px_-58px_rgba(17,19,24,.45)] sm:p-5">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-[.14em] text-ua">TRAYECTORIA DEL {periodo.toUpperCase()}</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">De la línea base hasta hoy</h2>
        </div>
        <p className="text-xs text-muted">La línea punteada marca la meta 70</p>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full overflow-visible" role="img" aria-label={`Trayectoria: ${conDatos.map((punto) => `reunión ${punto.numero}, ${Math.round(punto.score!)} puntos`).join("; ")}`}>
        <defs>
          <linearGradient id="meeting-trajectory-area" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#9e1b32" stopOpacity=".2" />
            <stop offset="1" stopColor="#9e1b32" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 25, 50, 75, 100].map((valor) => <line key={valor} x1={L} y1={y(valor)} x2={W - R} y2={y(valor)} stroke="var(--border)" strokeWidth="1" />)}
        <line x1={L} y1={y(70)} x2={W - R} y2={y(70)} stroke="var(--foreground)" strokeOpacity=".45" strokeWidth="1.5" strokeDasharray="7 8" />
        <text x={W - R} y={y(70) - 9} textAnchor="end" className="fill-muted" fontSize="12">META 70</text>
        {area && <path d={area} fill="url(#meeting-trajectory-area)" />}
        {conDatos.length > 1 && <path d={linea} pathLength="1" fill="none" stroke="#9e1b32" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" className="meeting-line" />}
        {conDatos.map((punto, indice) => (
          <g key={punto.numero} className="meeting-point" style={{ "--meeting-delay": `${indice * 120 + 350}ms` } as CSSProperties}>
            <circle cx={x(punto.indice)} cy={y(punto.score!)} r="10" fill="var(--surface)" stroke="#9e1b32" strokeWidth="5" />
            <text x={x(punto.indice)} y={y(punto.score!) - 20} textAnchor="middle" className="fill-foreground" fontSize="20" fontWeight="700">{Math.round(punto.score!)}</text>
          </g>
        ))}
      </svg>
      <div className="mt-2 grid gap-2" style={{ gridTemplateColumns: `repeat(${puntos.length}, minmax(0, 1fr))` }}>
        {puntos.map((punto, indice) => (
          <div key={punto.numero} className="meeting-card-enter rounded-xl border border-border bg-surface-muted/65 px-3 py-2 text-center" style={{ "--meeting-delay": `${indice * 90 + 450}ms` } as CSSProperties}>
            <span className="font-mono text-[0.65rem] text-muted-2">R{punto.numero}</span>
            <strong className="mt-0.5 block text-lg">{punto.score === null ? "—" : Math.round(punto.score)}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function Barra({ c }: { c: CompetenciaDiagnostico }) {
  const score = c.score ?? 0;
  const falta = Math.max(0, Math.round(ESPERADO - score));
  const pct = Math.min(100, (score / ESPERADO) * 100);
  const critica = c.severidad === "CRITICO";
  return (
    <li>
      <div className="mb-2 flex items-baseline justify-between gap-6">
        <span className="flex min-w-0 items-baseline gap-3">
          <span className="font-mono text-base text-muted-2">{c.codigo}</span>
          <span className="truncate text-2xl font-medium tracking-tight sm:text-3xl">
            {c.nombre}
          </span>
        </span>
        <span
          className={`shrink-0 font-mono text-3xl font-semibold tabular-nums sm:text-4xl ${
            critica ? "text-incipiente" : "text-proceso"
          }`}
        >
          −{falta}
        </span>
      </div>
      <div className="h-4 overflow-hidden rounded-full bg-surface-muted ring-1 ring-inset ring-border">
        <div
          className={`h-full rounded-full ${critica ? "bg-incipiente" : "bg-proceso"}`}
          style={{ width: `${Math.max(pct, 2)}%` }}
        />
      </div>
    </li>
  );
}

export default async function ReunionPage({
  params,
  searchParams,
}: PageProps<"/reunion/[nivelId]">) {
  const { nivelId } = await params;
  const sp = await searchParams;
  const pedido = typeof sp.paso === "string" ? sp.paso : "";
  const paso: Paso = PASOS.includes(pedido as Paso) ? (pedido as Paso) : PASOS[0];
  const n = PASOS.indexOf(paso);

  const user = await requireCoordinador();
  const d = await construirDiagnostico(nivelId, user.id);
  if (!d) notFound();

  if (!d.reunionActual || d.totalVotos === 0) redirect(`/niveles/${nivelId}`);
  const [informe, acuerdos, totalActas] = await Promise.all([
    informeVigente(d),
    acuerdosDelNivel(nivelId, d.reunionActual),
    prisma.acta.count({ where: { reunionId: d.reunionActual.id } }),
  ]);
  const contenido =
    informe?.estado === "LISTO" && informe.vigente ? (informe.contenido as unknown as TipoInforme) : null;
  const cobertura = coberturaReunion(d.participacion);
  const lectura = lecturaDelNivel(d.competencias);

  const conDatos = d.competencias.filter((c) => c.score !== null);
  const fortalezas = conDatos.filter((c) => c.severidad === "CONSOLIDADO");
  const porTrabajar = lectura.prioridades;
  const atender = d.resumen.criticas + d.resumen.enRiesgo;
  const primera = porTrabajar[0] ?? null;
  const periodo = d.nivel.modalidad === "VESPERTINO_TECH" ? "trimestre" : "semestre";
  const puntosPeriodo: PuntoPeriodo[] = (d.competencias[0]?.trayectoria ?? []).map((punto) => {
    const esPosterior = punto.numero > (d.reunionActual?.numero ?? 1);
    const scores = d.competencias
      .map((competencia) => competencia.trayectoria.find((item) => item.numero === punto.numero)?.score ?? null)
      .filter((score): score is number => score !== null);
    return {
      numero: punto.numero,
      fase: punto.fase,
      score: !esPosterior && scores.length > 0 ? scores.reduce((total, score) => total + score, 0) / scores.length : null,
    };
  });
  const promedioActual = puntosPeriodo.find((punto) => punto.numero === d.reunionActual?.numero)?.score ?? null;
  const cambioPeriodo = compararConLineaBase(d.competencias)?.puntos ?? null;
  const esCierre = d.reunionActual?.fase === "CIERRE";
  const esBase = d.reunionActual?.fase === "BASE";
  const resultadoGlobal = Math.round(promedioActual ?? 0);
  const veredicto = lectura.titulo;

  const ir = (i: number) => `/reunion/${nivelId}?paso=${PASOS[i]}`;

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#111318]">
      {/* Encabezado mínimo: de qué reunión estamos hablando, y la salida. */}
      <header className="grid items-center gap-4 border-b border-black/8 px-5 py-3.5 sm:px-10 lg:grid-cols-[1fr_auto_1fr]">
        <div>
          <p className="text-sm font-semibold">{d.nivel.nombre}</p>
          <p className="mt-0.5 text-xs text-muted-2">{esCierre ? `Cierre del ${periodo}` : esBase ? `Línea base del ${periodo}` : `Seguimiento del ${periodo}`}</p>
          <p className="mt-1 text-xs text-muted">{totalActas === 0 || cobertura.completos < cobertura.esperados ? "Preliminar · " : ""}{cobertura.completos}/{cobertura.esperados} docentes completaron</p>
        </div>
        <RutaReuniones puntos={puntosPeriodo} actual={d.reunionActual?.numero ?? 1} />
        <div className="flex items-center justify-end gap-5">
          <Link href={`/reunion/${nivelId}/material`} className="text-sm font-medium text-ua transition-colors hover:text-ua-dark">
            Guardar o compartir
          </Link>
          <Link
            href={`/niveles/${nivelId}/resultados`}
            className="text-sm text-muted-2 transition-colors hover:text-foreground"
          >
            Salir de la presentación
          </Link>
        </div>
      </header>

      <main className="meeting-slide mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-6 py-4 sm:px-12 sm:py-5">
        <p className="mb-4 font-mono text-sm uppercase tracking-[0.18em] text-muted-2">
          {TITULO[paso]}
        </p>

        {paso === "como-vamos" && (
          <div className="grid gap-10 lg:grid-cols-[1.25fr_.75fr] lg:items-center">
            <div>
              <p className="text-lg text-muted sm:text-xl">¿El nivel está logrando sus competencias?</p>
              <p className={`mt-4 text-4xl font-semibold tracking-tight sm:text-6xl ${atender === 0 && lectura.sinEvaluar === 0 ? "text-logrado" : d.resumen.criticas > 0 ? "text-incipiente" : "text-proceso"}`}>{veredicto}</p>
              <p className="mt-6 max-w-2xl text-xl leading-relaxed text-muted sm:text-2xl">
                {conDatos.length === 0 ? "Todavía no hay evidencia de logro para calcular un puntaje." : esBase
                  ? `Este es el punto de partida del ${periodo}: ${conDatos.length - atender} de ${conDatos.length} competencias alcanzan lo esperado.`
                  : esCierre
                    ? `El ${periodo} cierra con ${conDatos.length - atender} de ${conDatos.length} competencias en la meta${cambioPeriodo === null ? "." : ` y un cambio de ${cambioPeriodo >= 0 ? "+" : ""}${cambioPeriodo} puntos desde R1.`}`
                    : `${conDatos.length - atender} de ${conDatos.length} competencias alcanzan lo esperado${cambioPeriodo === null ? "." : `; el promedio se movió ${cambioPeriodo >= 0 ? "+" : ""}${cambioPeriodo} puntos desde R1.`}`}
              </p>
            </div>
            <div className="meeting-score-orbit mx-auto grid size-60 place-items-center rounded-full p-4 sm:size-72" style={{ background: `conic-gradient(${resultadoGlobal >= ESPERADO ? "#35a77d" : resultadoGlobal < 40 ? "#d64a63" : "#d7a536"} ${resultadoGlobal * 3.6}deg, #eceef1 0deg)` }}>
              <div className="grid h-full w-full place-items-center rounded-full bg-white text-center shadow-[inset_0_0_0_1px_rgba(17,19,24,.06)]">
                <div><span className="font-mono text-6xl font-semibold tabular-nums">{promedioActual === null ? "—" : resultadoGlobal}</span><span className="block text-xs uppercase tracking-[.14em] text-muted-2">promedio · meta 70</span></div>
              </div>
            </div>
          </div>
        )}

        {paso === "trayectoria" && (
          <div>
            <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">{esBase ? "Aquí comienza la trayectoria" : esCierre ? `Así cerró el ${periodo}` : "Lo que se ha movido desde R1"}</h1>
                <p className="mt-3 text-lg text-muted">{esBase ? "Las siguientes reuniones mostrarán qué avanza y qué permanece plano." : cambioPeriodo === null ? "Aún falta una línea base comparable." : cambioPeriodo > 0 ? `El nivel avanzó ${cambioPeriodo} puntos en promedio.` : cambioPeriodo < 0 ? `El nivel retrocedió ${Math.abs(cambioPeriodo)} puntos en promedio.` : "El promedio permanece plano; conviene revisar las acciones acordadas."}</p>
              </div>
            </div>
            <TrayectoriaPeriodo puntos={puntosPeriodo} periodo={periodo} />
          </div>
        )}

        {paso === "que-falta" && (
          <div>
            <ul className="flex flex-col gap-8">
              {porTrabajar.map((c) => (
                <Barra key={c.id} c={c} />
              ))}
            </ul>
            {fortalezas.length > 0 && (
              <p className="mt-10 text-lg text-muted sm:text-xl">
                Ya llegaron:{" "}
                <span className="font-medium text-logrado">
                  {fortalezas.map((c) => c.nombre).join(", ")}
                </span>
                .
              </p>
            )}
          </div>
        )}

        {paso === "por-donde" && primera && (
          <div>
            <p className="text-4xl font-semibold tracking-tight sm:text-6xl">
              {primera.codigo} {primera.nombre}
            </p>
            <p className="mt-6 text-xl leading-relaxed text-muted sm:text-2xl">
              {primera.indicadoresConDisenso > 0 ? "Primero, acordar qué cuenta como logro." : <>Es una de las competencias que requiere atención
              {primera.delta !== null && Math.abs(primera.delta) < 1
                ? " y no se ha movido desde la primera reunión"
                : ""}
              .</>}
            </p>
            <p className="mt-6 border-l-4 border-incipiente pl-6 text-lg">{leerPrioridad(primera).evidencia}</p>
            <p className="mt-4 text-xl font-medium">{leerPrioridad(primera).accion}</p>
          </div>
        )}
        {paso === "por-donde" && !primera && <p className="text-2xl text-muted">{conDatos.length ? "El equipo puede acordar cómo sostener los logros observados." : "Reúnan ejemplos del trabajo del curso para definir un primer foco."}</p>}

        {paso === "el-equipo" && (
          <div className="flex flex-col gap-8">
            {d.percepciones.length === 0 ? (
              <p className="text-2xl text-muted">
                Nadie dejó comentarios abiertos en esta reunión.
              </p>
            ) : (
              d.percepciones.map((p, i) => (
                <div key={i}>
                  <p className="text-base text-muted-2 sm:text-lg">
                    {p.docente} · {p.asignatura}
                  </p>
                  {p.dificultad && (
                    <p className="mt-2 text-xl leading-relaxed sm:text-2xl">“{p.dificultad}”</p>
                  )}
                  {p.sugerencia && (
                    <p className="mt-3 text-lg leading-relaxed text-muted sm:text-xl">
                      Propone: {p.sugerencia}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {paso === "que-proponemos" && (
          <div>
            {contenido ? (
              <>
                <p className="text-2xl leading-relaxed sm:text-3xl">{contenido.sintesis}</p>
                {contenido.disensos?.length > 0 && (
                  <div className="mt-10 rounded-2xl border border-proceso-line bg-proceso-tint p-6">
                    <p className="font-mono text-sm uppercase tracking-[0.14em] text-proceso">
                      Criterios que el equipo no comparte
                    </p>
                    <p className="mt-3 text-lg leading-relaxed sm:text-xl">
                      {contenido.disensos[0].comoResolver}
                    </p>
                  </div>
                )}
              </>
            ) : (
              <p className="text-2xl text-muted">
                Todavía no has generado las recomendaciones. Puedes hacerlo desde el análisis.
              </p>
            )}
          </div>
        )}

        {paso === "acuerdos" && (
          <div>
            {acuerdos.arrastrados.length > 0 && <div className="mb-6 rounded-2xl border border-border p-5">
              <h2 className="mb-3 text-lg font-semibold">Pendientes de reuniones anteriores</h2>
              <ul className="space-y-2 text-sm">{acuerdos.arrastrados.map((a) => <li key={a.id}><strong>R{a.reunion.numero}</strong> · {a.texto} · {a.responsable ?? "Por asignar"} · {a.plazo ?? "Sin plazo"}</li>)}</ul>
            </div>}
            {acuerdos.deEstaReunion.length > 0 && (
              <ul className="mb-10 flex flex-col gap-5">
                {acuerdos.deEstaReunion.map((a) => (
                  <li key={a.id} className="border-l-4 border-logrado pl-6">
                    <p className="text-xl leading-relaxed sm:text-2xl">{a.texto}</p>
                    <p className="mt-1.5 text-base text-muted-2">
                      {a.responsable}
                      {a.plazo && ` · ${a.plazo}`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <div className="rounded-[2rem] border border-border bg-surface p-7 shadow-[0_28px_80px_-58px_rgba(17,19,24,.48)]">
              <p className="mb-4 text-lg text-muted sm:text-xl">
                Escríbelo ahora, con el equipo mirando.
              </p>
              <AcuerdoForm
                nivelId={nivelId}
                competencias={d.competencias.map((c) => ({
                  id: c.id,
                  codigo: c.codigo,
                  nombre: c.nombre,
                }))}
              />
            </div>
          </div>
        )}
      </main>

      <NavegacionPresentacion
        anterior={n > 0 ? ir(n - 1) : undefined}
        siguiente={n < PASOS.length - 1 ? ir(n + 1) : undefined}
        salida={`/niveles/${nivelId}/resultados`}
        actual={n}
        total={PASOS.length}
      />
    </div>
  );
}
