import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireCoordinador } from "@/lib/require-coordinador";
import { compararConLineaBase, construirDiagnostico, leerPrioridad, lecturaDelNivel, META_CICLO, type CompetenciaDiagnostico, type Severidad } from "@/lib/diagnostico";
import { coberturaReunion } from "@/lib/avance-reunion";
import { acuerdosDelNivel } from "@/lib/actions/acuerdos";
import { informeVigente } from "@/lib/actions/informe";
import type { TipoInforme } from "@/lib/ai/informe";
import { HITO_CICLO, NOMBRE_CICLO, type CicloMalla } from "@/lib/malla-psicologia";
import {
  AccionesMaterial,
  type CompetenciaParaExportar,
  type PuntoParaExportar,
} from "./acciones-material";

const META = META_CICLO;

const ESTADO: Record<Severidad, string> = {
  CRITICO: "Crítico",
  EN_RIESGO: "En riesgo",
  CONSOLIDADO: "Logrado",
  SIN_DATOS: "Sin evaluar",
};

const COLOR: Record<Severidad, string> = {
  CRITICO: "#d64a63",
  EN_RIESGO: "#d7a536",
  CONSOLIDADO: "#35a77d",
  SIN_DATOS: "#777f8b",
};

function BrechaVisual({ competencia }: { competencia: CompetenciaDiagnostico }) {
  const score = Math.round(competencia.score ?? 0);
  const color = COLOR[competencia.severidad];
  return (
    <li className="grid grid-cols-[minmax(6rem,1fr)_minmax(7rem,1.4fr)_3rem] items-center gap-2 sm:grid-cols-[minmax(9rem,1.15fr)_minmax(13rem,2fr)_4rem] sm:gap-4">
      <div className="min-w-0">
        <p className="font-mono text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-white/42">{competencia.codigo}</p>
        <p className="truncate text-sm font-semibold text-white/82">{competencia.nombre}</p>
      </div>
      <div className="relative h-3 rounded-full bg-white/10">
        <span className="absolute -top-1.5 h-6 border-l border-dashed border-white/45" style={{ left: `${META}%` }} aria-hidden="true" />
        <span className="block h-full rounded-full" style={{ width: `${score}%`, backgroundColor: color }} />
      </div>
      <span className="text-right font-mono text-xl font-semibold tabular-nums" style={{ color }}>{competencia.score === null ? "—" : score}</span>
    </li>
  );
}

function TablaCompetencias({ competencias }: { competencias: CompetenciaDiagnostico[] }) {
  return (
    <div className="overflow-hidden rounded-3xl border border-[#dfe1e8] bg-white">
      <div className="hidden grid-cols-[minmax(8rem,.9fr)_5rem_6rem_minmax(14rem,2fr)] gap-3 border-b border-[#dfe1e8] bg-[#f5f6f8] px-5 py-3 font-mono text-[0.62rem] font-semibold uppercase tracking-[0.11em] text-[#6d7480] sm:grid">
        <span>Competencia</span><span>Puntaje</span><span>Estado</span><span>Lectura principal</span>
      </div>
      {competencias.map((competencia) => {
        const score = competencia.score === null ? null : Math.round(competencia.score);
        const foco = competencia.indicadorMasDebil?.texto ?? "Aún no hay evidencia suficiente para precisar el foco.";
        return (
          <div key={competencia.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 border-b border-[#eceef2] px-5 py-3.5 last:border-b-0 sm:grid-cols-[minmax(8rem,.9fr)_5rem_6rem_minmax(14rem,2fr)] sm:gap-3">
            <div className="min-w-0"><span className="font-mono text-[0.64rem] font-semibold text-[#777e89]">{competencia.codigo}</span><p className="truncate text-sm font-semibold text-[#17191f]">{competencia.nombre}</p></div>
            <span className="font-mono text-xl font-semibold tabular-nums text-[#17191f]">{score ?? "—"}</span>
            <span className="col-start-2 row-start-2 text-right text-xs font-semibold sm:col-start-auto sm:row-start-auto sm:text-left" style={{ color: COLOR[competencia.severidad] }}>{ESTADO[competencia.severidad]}</span>
            <p className="col-span-2 row-start-3 mt-2 line-clamp-2 text-xs leading-relaxed text-[#5f6671] sm:col-span-1 sm:row-start-auto sm:mt-0">{foco}</p>
          </div>
        );
      })}
    </div>
  );
}

function TrayectoriaNivel({ puntos, meta, cambio }: { puntos: PuntoParaExportar[]; meta: number; cambio: ReturnType<typeof compararConLineaBase> }) {
  const conDatos = puntos.filter((punto): punto is PuntoParaExportar & { score: number } => punto.score !== null);
  const ancho = 760;
  const alto = 280;
  const margenX = 74;
  const inicioY = 32;
  const baseY = 222;
  const x = (numero: number) => margenX + (numero - 1) * ((ancho - margenX * 2) / Math.max(1, puntos.length - 1));
  const y = (score: number) => baseY - (score / 100) * (baseY - inicioY);
  const camino = conDatos.map((punto, indice) => `${indice === 0 ? "M" : "L"} ${x(punto.numero)} ${y(punto.score)}`).join(" ");
  const area = conDatos.length > 1
    ? `${camino} L ${x(conDatos.at(-1)?.numero ?? 1)} ${baseY} L ${x(conDatos[0].numero)} ${baseY} Z`
    : "";

  return (
    <div className="flex h-full flex-col rounded-[1.8rem] border border-[#dfe3ea] bg-white p-6">
      <div className="flex items-start justify-between gap-4">
        <div><p className="font-mono text-[0.63rem] font-semibold uppercase tracking-[.14em] text-[#777e89]">EVOLUCIÓN ENTRE REUNIONES</p><h3 className="mt-1 text-xl font-semibold tracking-[-.025em]">¿El nivel se está acercando?</h3></div>
        {cambio && <div className="rounded-2xl bg-[#f1f4f8] px-4 py-2 text-right"><span className="block font-mono text-lg font-semibold text-[#111318]">{cambio.puntos > 0 ? "+" : ""}{cambio.puntos}</span><span className="block text-[0.62rem] text-[#69717d]">desde R1 · {cambio.competencias} comparables</span></div>}
      </div>
      <svg viewBox={`0 0 ${ancho} ${alto}`} className="mt-3 min-h-0 w-full flex-1" role="img" aria-label="Trayectoria del promedio del nivel entre reuniones">
        <defs>
          <linearGradient id="area-trayectoria" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#b23a4a" stopOpacity=".25" /><stop offset="1" stopColor="#b23a4a" stopOpacity="0" /></linearGradient>
          <linearGradient id="linea-trayectoria" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#b23a4a" /><stop offset="1" stopColor="#466fa8" /></linearGradient>
        </defs>
        {[0, 25, 50, 75, 100].map((valor) => (
          <g key={valor}><line x1={margenX} x2={ancho - margenX} y1={y(valor)} y2={y(valor)} stroke="#dfe3e9" strokeWidth="1" /><text x={margenX - 18} y={y(valor) + 4} textAnchor="end" fill="#8a919b" fontSize="12" fontFamily="monospace">{valor}</text></g>
        ))}
        <line x1={margenX} x2={ancho - margenX} y1={y(meta)} y2={y(meta)} stroke="#111318" strokeWidth="1.5" strokeDasharray="7 7" opacity=".62" />
        <text x={ancho - margenX} y={y(meta) - 9} textAnchor="end" fill="#111318" fontSize="12" fontWeight="700">META {meta}</text>
        {area && <path d={area} fill="url(#area-trayectoria)" />}
        {conDatos.length > 1 && <path d={camino} fill="none" stroke="url(#linea-trayectoria)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />}
        {puntos.map((punto) => {
          const cx = x(punto.numero);
          const cy = punto.score === null ? baseY : y(punto.score);
          return (
            <g key={punto.numero}>
              <circle cx={cx} cy={cy} r={punto.score === null ? 6 : 10} fill={punto.score === null ? "#d9dde4" : "#fff"} stroke={punto.score === null ? "#d9dde4" : "#b23a4a"} strokeWidth={punto.score === null ? 0 : 5} />
              {punto.score !== null && <text x={cx} y={cy - 18} textAnchor="middle" fill="#111318" fontSize="16" fontWeight="700">{Math.round(punto.score)}</text>}
              <text x={cx} y={baseY + 28} textAnchor="middle" fill={punto.score === null ? "#a0a6b0" : "#444b55"} fontSize="13" fontWeight="700">R{punto.numero}</text>
              <text x={cx} y={baseY + 46} textAnchor="middle" fill="#8b929c" fontSize="10">{punto.score === null ? "pendiente" : punto.fase}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function PerfilCompetencias({ competencias }: { competencias: CompetenciaDiagnostico[] }) {
  return (
    <div className="grid h-full grid-cols-2 gap-3">
      {competencias.map((competencia) => {
        const score = Math.round(competencia.score ?? 0);
        const color = COLOR[competencia.severidad];
        return (
          <article key={competencia.id} className="grid grid-cols-[4.3rem_1fr] items-center gap-3 rounded-[1.35rem] border border-[#e1e4e9] bg-white p-3.5">
            <div className="relative grid h-[4.3rem] w-[4.3rem] place-items-center rounded-full" style={{ background: `conic-gradient(${color} ${score * 3.6}deg, #eceef2 0deg)` }}>
              <span className="absolute inset-[7px] rounded-full bg-white" />
              <span className="relative font-mono text-lg font-semibold tabular-nums text-[#111318]">{competencia.score === null ? "—" : score}</span>
            </div>
            <div className="min-w-0"><p className="font-mono text-[0.58rem] font-semibold uppercase tracking-[.1em]" style={{ color }}>{competencia.codigo} · {ESTADO[competencia.severidad]}</p><h3 className="mt-1 line-clamp-2 text-sm font-semibold leading-snug text-[#17191f]">{competencia.nombre}</h3><p className="mt-1 text-[0.65rem] text-[#777e89]">{competencia.score === null ? "Sin evidencia" : score >= META ? "Meta alcanzada" : `Faltan ${META - score} puntos`}</p></div>
          </article>
        );
      })}
    </div>
  );
}

export default async function MaterialReunionPage({
  params,
}: {
  params: Promise<{ nivelId: string }>;
}) {
  const { nivelId } = await params;
  const user = await requireCoordinador();
  const diagnostico = await construirDiagnostico(nivelId, user.id);
  if (!diagnostico) notFound();
  if (!diagnostico.reunionActual || diagnostico.totalVotos === 0) redirect(`/niveles/${nivelId}`);

  const [informe, totalActas, acuerdos] = await Promise.all([
    informeVigente(diagnostico),
    prisma.acta.count({ where: { reunionId: diagnostico.reunionActual.id } }),
    acuerdosDelNivel(nivelId, diagnostico.reunionActual),
  ]);
  const contenido = informe?.estado === "LISTO" && informe.vigente ? (informe.contenido as TipoInforme) : null;
  const { evaluadas: conDatos, promedio, logradas, prioridades: porTrabajar, sinEvaluar, titulo: veredicto } = lecturaDelNivel(diagnostico.competencias);
  const cambio = compararConLineaBase(diagnostico.competencias);
  const cobertura = coberturaReunion(diagnostico.participacion);
  const preliminar = totalActas === 0 || cobertura.completos < cobertura.esperados;
  const esCierre = diagnostico.reunionActual.fase === "CIERRE";
  const acuerdosParaMostrar = [...acuerdos.deEstaReunion, ...acuerdos.arrastrados];
  const paginasAcuerdos = Array.from({ length: Math.max(1, Math.ceil(acuerdosParaMostrar.length / 3)) }, (_, i) =>
    acuerdosParaMostrar.slice(i * 3, i * 3 + 3),
  );
  const totalPaginas = String(4 + paginasAcuerdos.length).padStart(2, "0");
  const ciclo = NOMBRE_CICLO[diagnostico.nivel.ciclo as CicloMalla];
  const reunion = `Reunión ${diagnostico.reunionActual.numero}${esCierre ? " · Cierre" : ""}`;
  const periodo = diagnostico.nivel.modalidad === "VESPERTINO_TECH" ? "trimestre" : "semestre";
  const trayectoria: PuntoParaExportar[] = (diagnostico.competencias[0]?.trayectoria ?? []).map((punto) => {
    const puntajes = diagnostico.competencias
      .map((competencia) => competencia.trayectoria.find((registro) => registro.numero === punto.numero)?.score ?? null)
      .filter((score): score is number => score !== null);
    const esPosterior = punto.numero > diagnostico.reunionActual!.numero;
    return {
      numero: punto.numero,
      fase: punto.fase,
      score: esPosterior || puntajes.length === 0
        ? null
        : puntajes.reduce((total, score) => total + score, 0) / puntajes.length,
    };
  });
  const competenciasExportables: CompetenciaParaExportar[] = diagnostico.competencias.map((competencia) => ({
    codigo: competencia.codigo,
    nombre: competencia.nombre,
    score: competencia.score,
    estado: ESTADO[competencia.severidad],
    brecha: competencia.score === null ? null : Math.max(0, META - Math.round(competencia.score)),
    cambio: competencia.delta,
    foco: competencia.indicadorMasDebil?.texto ?? "Sin evidencia suficiente",
    docentesQueEvaluaron: competencia.docentesQueEvaluaron,
    docentesEsperados: competencia.docentesEsperados,
    indicadores: competencia.indicadores.map((indicador) => ({
      texto: indicador.texto,
      score: indicador.score,
      estado: ESTADO[indicador.severidad],
      disenso: indicador.disenso,
      focosMarcados: indicador.focosMarcados,
    })),
  }));

  return (
    <div className="min-h-screen bg-[#e9ebf0] text-[#111318]">
      <style>{`
        @page { size: 13.333in 7.5in; margin: 0; }
        @media print {
          html, body { background: white !important; }
          .report-toolbar, .report-back { display: none !important; }
          .report-deck { display: block !important; padding: 0 !important; }
          .report-slide header { display: block !important; }
          .report-slide header.report-header-row { display: flex !important; }
          .report-slide { width: 13.333in !important; height: 7.5in !important; min-height: 7.5in !important; margin: 0 !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; break-after: page; page-break-after: always; }
          .report-slide:last-child { break-after: auto; page-break-after: auto; }
        }
      `}</style>
      <AccionesMaterial
        nombreNivel={diagnostico.nivel.nombre}
        reunion={reunion}
        ciclo={ciclo}
        periodo={periodo}
        promedio={promedio === null ? null : Math.round(promedio)}
        meta={META}
        logradas={logradas}
        veredicto={veredicto}
        trayectoria={trayectoria}
        cobertura={cobertura}
        preliminar={preliminar}
        acta={totalActas > 0}
        prioridades={porTrabajar.map(({ codigo, nombre, severidad, indicadoresConDisenso, score }) => ({
          codigo, nombre, estado: ESTADO[severidad],
          texto: indicadoresConDisenso > 0 ? "Acordar criterio" : `${Math.max(0, Math.round(META - (score ?? 0)))} pts para la meta`,
        }))}
        competencias={competenciasExportables}
      />

      <div className="report-back mx-auto flex max-w-7xl px-5 pt-5 sm:px-8">
        <Link href={`/niveles/${nivelId}/resultados`} className="text-sm font-medium text-[#606773] hover:text-[#111318]">← Volver a los resultados</Link>
      </div>

      <main className="report-deck mx-auto flex max-w-7xl flex-col gap-8 p-5 sm:p-8">
        <section className="report-slide relative overflow-hidden rounded-[2.25rem] bg-[#11131a] p-6 text-white shadow-[0_36px_100px_-56px_rgba(17,19,26,.85)] sm:p-10 lg:aspect-video lg:p-14">
          <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_88%_10%,rgba(178,58,74,.46),transparent_34%),radial-gradient(circle_at_8%_92%,rgba(49,92,146,.44),transparent_38%)]" />
          <div className="relative flex h-full flex-col">
            <header className="report-header-row flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center sm:gap-8">
              <div className="flex items-center gap-4"><span className="grid h-20 w-28 place-items-center rounded-2xl bg-white p-2"><Image src="/logo-ua.png" width={96} height={74} alt="Universidad Autónoma de Chile" className="max-h-16 w-auto object-contain" priority /></span><span className="h-10 border-l border-white/16" /><div><p className="font-mono text-[0.66rem] font-semibold tracking-[0.15em] text-[#f0a4b2]">COMUNIDADES ACADÉMICAS</p><p className="mt-1 text-xs text-white/48">Psicología</p></div></div>
              <p className="text-left text-sm text-white/70 sm:text-right">{diagnostico.nivel.nombre}<br />{reunion} · {diagnostico.nivel.modalidad === "DIURNO" ? "Diurno" : "Vespertino"}<br />{preliminar ? "Preliminar · " : ""}{cobertura.completos}/{cobertura.esperados} docentes completaron</p>
            </header>

            <div className="mt-10 grid flex-1 gap-8 sm:grid-cols-[.82fr_1.18fr] sm:gap-12">
              <div className="flex flex-col justify-center">
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#f0a4b2]">RESULTADO DEL NIVEL</p>
                <h1 className="mt-4 max-w-xl text-4xl font-semibold leading-[1.05] tracking-[-.045em] sm:text-5xl">{veredicto}</h1>
                <p className="mt-5 max-w-lg text-lg leading-relaxed text-white/70">{conDatos.length > 0 ? `${logradas} de ${conDatos.length} competencias evaluadas alcanzaron la meta.` : "Todavía no hay evidencia para calcular un puntaje."}{sinEvaluar > 0 && ` ${sinEvaluar} sin puntaje.`}{esCierre && cambio && ` Cambio desde R1: ${cambio.puntos > 0 ? "+" : ""}${cambio.puntos} puntos en ${cambio.competencias} competencias comparables.`}</p>
                <div className="mt-8 grid max-w-lg grid-cols-3 gap-3">
                  <div className="rounded-2xl border border-white/12 bg-white/[.07] p-4"><span className="block font-mono text-3xl font-semibold">{promedio === null ? "—" : Math.round(promedio)}</span><span className="mt-1 block text-xs text-white/60">promedio</span></div>
                  <div className="rounded-2xl border border-white/12 bg-white/[.07] p-4"><span className="block font-mono text-3xl font-semibold">{META}</span><span className="mt-1 block text-xs text-white/48">meta del ciclo</span></div>
                  <div className="rounded-2xl border border-white/12 bg-white/[.07] p-4"><span className="block font-mono text-3xl font-semibold">{logradas}/{conDatos.length}</span><span className="mt-1 block text-xs text-white/48">logradas</span></div>
                </div>
              </div>

              <div className="flex flex-col justify-center rounded-[2rem] border border-white/10 bg-white/[.055] p-7 backdrop-blur-sm">
                <div className="flex items-end justify-between"><div><p className="font-mono text-[0.65rem] font-semibold tracking-[.13em] text-white/42">COMPETENCIAS</p><h2 className="mt-1 text-2xl font-semibold">Distancia a la meta</h2></div><span className="text-xs text-white/42">Línea = 70</span></div>
                <ol className="mt-7 flex flex-col gap-5">
                  {diagnostico.competencias.map((competencia) => <BrechaVisual key={competencia.id} competencia={competencia} />)}
                </ol>
              </div>
            </div>
            <footer className="mt-7 flex items-center justify-between border-t border-white/10 pr-3 pt-4 text-xs text-white/60"><span>{ciclo} · {HITO_CICLO[diagnostico.nivel.ciclo as CicloMalla]}</span><span>{totalActas > 0 ? "Acta subida" : "Acta pendiente"} · 01/{totalPaginas}</span></footer>
          </div>
        </section>

        <section className="report-slide overflow-hidden rounded-[2.25rem] bg-[#f4f5f8] p-6 shadow-[0_36px_100px_-62px_rgba(17,19,26,.55)] sm:p-10 lg:aspect-video lg:p-14">
          <div className="flex h-full flex-col">
            <header className="report-header-row flex items-end justify-between gap-8"><div><p className="font-mono text-xs font-semibold tracking-[.15em] text-[#b23a4a]">TRAYECTORIA Y PERFIL</p><h2 className="mt-2 text-3xl font-semibold tracking-[-.04em] sm:text-4xl">Una lectura visual del nivel</h2></div><p className="max-w-sm text-right text-sm leading-relaxed text-[#6a717c]">La línea muestra si el curso avanza entre reuniones. Los anillos revelan dónde está la mayor distancia.</p></header>
            <div className="mt-7 grid min-h-0 flex-1 gap-5 sm:grid-cols-[1.18fr_.82fr]">
              <TrayectoriaNivel puntos={trayectoria} meta={META} cambio={cambio} />
              <PerfilCompetencias competencias={diagnostico.competencias} />
            </div>
            <footer className="mt-5 flex justify-between text-xs text-[#626a76]"><span>{diagnostico.nivel.nombre} · {reunion}</span><span>Meta: {META} puntos · 02/{totalPaginas}</span></footer>
          </div>
        </section>

        <section className="report-slide overflow-hidden rounded-[2.25rem] bg-[#f9f9fb] p-6 shadow-[0_36px_100px_-62px_rgba(17,19,26,.55)] sm:p-10 lg:aspect-video lg:p-14">
          <div className="flex h-full flex-col">
            <header><p className="font-mono text-xs font-semibold tracking-[.15em] text-[#b23a4a]">LOS DATOS</p><div className="mt-2 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end sm:gap-8"><h2 className="text-3xl font-semibold tracking-[-.04em] sm:text-4xl">Competencia por competencia</h2><p className="max-w-sm text-left text-sm leading-relaxed text-[#6a717c] sm:text-right">Escala de 0 a 100 · Meta del ciclo: {META} puntos</p></div></header>
            <div className="mt-8 flex-1"><TablaCompetencias competencias={diagnostico.competencias} /></div>
            <footer className="mt-5 flex justify-between text-xs text-[#626a76]"><span>{diagnostico.nivel.nombre} · {reunion}</span><span>03/{totalPaginas}</span></footer>
          </div>
        </section>

        <section className="report-slide overflow-hidden rounded-[2.25rem] bg-white p-6 shadow-[0_36px_100px_-62px_rgba(17,19,26,.55)] sm:p-10 lg:aspect-video lg:p-14">
          <div className="flex h-full flex-col">
            <header><p className="font-mono text-xs font-semibold tracking-[.15em] text-[#b23a4a]">QUÉ SIGNIFICA</p><h2 className="mt-2 text-3xl font-semibold tracking-[-.04em] sm:text-4xl">Dónde conviene concentrar el trabajo</h2></header>
            <div className="mt-7 flex-1">
              <ol className="grid gap-4 sm:auto-cols-fr sm:grid-flow-col">
                {porTrabajar.map((competencia) => {
                  const lectura = leerPrioridad(competencia);
                  const propuesta = contenido?.competencias.find((c) => c.codigo === competencia.codigo);
                  const accion = competencia.indicadoresConDisenso > 0
                    ? lectura.accion
                    : propuesta?.accionesParaEstudiantes[0]?.accion ?? propuesta?.decisionEpg.decision ?? lectura.accion;
                  return <li key={competencia.id} className="min-w-0 rounded-3xl border border-[#e1e3e8] border-t-4 bg-[#fafafd] p-5" style={{ borderTopColor: COLOR[competencia.severidad] }}>
                    <p className="font-mono text-xs font-semibold text-[#606876]">{competencia.codigo} · {competencia.indicadoresConDisenso > 0 ? "Acordar criterio" : ESTADO[competencia.severidad]}</p>
                    <h3 className="mt-2 text-xl font-semibold">{competencia.nombre}</h3>
                    <p className="mt-4 text-sm leading-relaxed"><strong className="block text-xs">Evidencia</strong>{lectura.evidencia}</p>
                    <p className="mt-4 line-clamp-7 text-sm leading-relaxed"><strong className="block text-xs">Qué hacer</strong>{accion}</p>
                  </li>;
                })}
                {porTrabajar.length === 0 && <li className="rounded-3xl border border-[#b8ded2] bg-[#edf8f4] p-6 text-lg font-semibold text-[#147354]">{conDatos.length > 0 ? "Sostengan las fortalezas y revisen las competencias que aún no tienen puntaje." : "Reúnan ejemplos del trabajo del curso antes de fijar prioridades."}</li>}
              </ol>
            </div>
            <footer className="mt-5 flex justify-between text-xs text-[#626a76]"><span>Prioridades para la conversación pedagógica</span><span>04/{totalPaginas}</span></footer>
          </div>
        </section>

        {paginasAcuerdos.map((acuerdosPagina, indice) => <section key={indice} className="report-slide relative overflow-hidden rounded-[2.25rem] bg-[#11131a] p-6 text-white shadow-[0_36px_100px_-56px_rgba(17,19,26,.85)] sm:p-10 lg:aspect-video lg:p-14">
          <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_90%_5%,rgba(49,172,159,.24),transparent_32%),radial-gradient(circle_at_10%_95%,rgba(178,58,74,.3),transparent_38%)]" />
          <div className="relative flex h-full flex-col">
            <header><p className="font-mono text-xs font-semibold tracking-[.15em] text-[#75d9ca]">SEGUIMIENTO</p><h2 className="mt-2 text-3xl font-semibold tracking-[-.04em] sm:text-4xl">{esCierre ? "Acuerdos para el próximo período" : "Acuerdos de la comunidad"}</h2></header>
            <div className="mt-6 flex-1">
              {acuerdosPagina.length === 0 ? <p className="rounded-3xl border border-white/10 bg-white/[.07] p-6 text-lg">Aún no hay acuerdos registrados. Definan una acción, un responsable y una fecha de revisión.</p> :
                <ul className="grid gap-3">{acuerdosPagina.map((acuerdo) => (
                  <li key={acuerdo.id} className="grid gap-3 rounded-2xl border border-white/10 bg-white/[.065] p-4 sm:grid-cols-[2fr_1fr_1fr]">
                    <div><p className="text-xs font-semibold text-[#75d9ca]">Reunión {acuerdo.reunion.numero}{acuerdo.competencia && ` · ${acuerdo.competencia.nombre}`} · {{PENDIENTE: "Pendiente", EN_CURSO: "En curso", CUMPLIDO: "Cumplido", DESCARTADO: "Descartado"}[acuerdo.estado]}</p><p className="mt-1 line-clamp-4 break-words text-sm leading-relaxed">{acuerdo.texto}</p></div>
                    <div className="min-w-0"><p className="text-xs text-white/60">Responsable</p><p className="mt-1 line-clamp-3 break-words text-sm font-medium">{acuerdo.responsable ?? "Por asignar"}</p></div>
                    <div className="min-w-0"><p className="text-xs text-white/60">Revisión</p><p className="mt-1 line-clamp-3 break-words text-sm font-medium">{acuerdo.plazo ?? "Por definir"}</p></div>
                  </li>
                ))}</ul>}
            </div>
            <footer className="mt-5 flex justify-between border-t border-white/10 pt-3 text-xs text-white/60"><span>{diagnostico.nivel.nombre} · {reunion}</span><span>{String(indice + 5).padStart(2, "0")}/{totalPaginas}</span></footer>
          </div>
        </section>)}
      </main>
    </div>
  );
}

export const dynamic = "force-dynamic";
