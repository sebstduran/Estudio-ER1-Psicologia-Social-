"use client";

import { useState } from "react";

export type IndicadorParaExportar = {
  texto: string;
  score: number | null;
  estado: string;
  disenso: boolean;
  focosMarcados: number;
};

export type CompetenciaParaExportar = {
  codigo: string;
  nombre: string;
  score: number | null;
  estado: string;
  brecha: number | null;
  cambio: number | null;
  foco: string;
  docentesQueEvaluaron: number;
  docentesEsperados: number;
  indicadores: IndicadorParaExportar[];
};

export type PuntoParaExportar = {
  numero: number;
  fase: string;
  score: number | null;
};

type Props = {
  nombreNivel: string;
  reunion: string;
  ciclo: string;
  periodo: string;
  promedio: number | null;
  meta: number;
  logradas: number;
  veredicto: string;
  trayectoria: PuntoParaExportar[];
  cobertura: { completos: number; esperados: number };
  preliminar: boolean;
  acta: boolean;
  prioridades: { codigo: string; nombre: string; estado: string; texto: string }[];
  competencias: CompetenciaParaExportar[];
};

const COLORES: Record<string, string> = {
  "Crítico": "#d64a63",
  "En riesgo": "#d7a536",
  "Logrado": "#35a77d",
  "Sin evaluar": "#777f8b",
};

function limpiarNombre(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

function protegerCsv(valor: string | number | null) {
  let texto = valor === null ? "" : String(valor);
  if (/^[=+\-@]/.test(texto)) texto = `'${texto}`;
  return `"${texto.replaceAll('"', '""')}"`;
}

function descargar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function acortar(texto: string, largo: number) {
  return texto.length > largo ? `${texto.slice(0, largo - 1).trim()}…` : texto;
}

function escaparXml(texto: string) {
  return texto
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function partirLineas(texto: string, largo = 30) {
  const palabras = texto.split(/\s+/);
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of palabras) {
    const candidata = actual ? `${actual} ${palabra}` : palabra;
    if (candidata.length > largo && actual) {
      lineas.push(actual);
      actual = palabra;
    } else {
      actual = candidata;
    }
  }
  if (actual) lineas.push(actual);
  return lineas.slice(0, 3);
}

function construirGrafico({
  nombreNivel,
  reunion,
  ciclo,
  periodo,
  promedio,
  meta,
  logradas,
  veredicto,
  trayectoria,
  cobertura,
  preliminar,
  acta,
  prioridades,
  competencias,
}: Props) {
  const evaluadas = competencias.filter((c) => c.score !== null).length;
  const alcance = promedio === null ? "Sin puntaje aún" : `${Math.max(0, meta - promedio)} puntos para la meta`;
  const colorPromedio = promedio === null ? COLORES["Sin evaluar"] : promedio >= meta ? COLORES["Logrado"] : promedio < 40 ? COLORES["Crítico"] : COLORES["En riesgo"];
  const lineasVeredicto = partirLineas(veredicto, 29)
    .map((linea, indice) => `<tspan x="90" dy="${indice === 0 ? 0 : 44}">${escaparXml(linea)}</tspan>`)
    .join("");

  const filasCompetencias = competencias
    .map((competencia, indice) => {
      const score = Math.round(competencia.score ?? 0);
      const color = COLORES[competencia.estado] ?? COLORES["Sin evaluar"];
      const y = 200 + indice * 88;
      const ancho = (score / 100) * 500;
      const metaX = 900 + (meta / 100) * 500;
      return `
        <g>
          <rect x="620" y="${y}" width="890" height="70" rx="22" fill="#ffffff" fill-opacity="0.055" stroke="#ffffff" stroke-opacity="0.095" />
          <text x="652" y="${y + 29}" fill="#ffffff" fill-opacity="0.48" font-family="Arial, Helvetica, sans-serif" font-size="14" font-weight="700" letter-spacing="1.4">${escaparXml(competencia.codigo)} · ${escaparXml(competencia.estado.toUpperCase())}</text>
          <text x="652" y="${y + 52}" fill="#ffffff" fill-opacity="0.92" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="700">${escaparXml(acortar(competencia.nombre, 24))}</text>
          <rect x="900" y="${y + 27}" width="500" height="15" rx="7.5" fill="#ffffff" fill-opacity="0.09" />
          <rect x="900" y="${y + 27}" width="${ancho}" height="15" rx="7.5" fill="${color}" />
          <line x1="${metaX}" y1="${y + 18}" x2="${metaX}" y2="${y + 51}" stroke="#ffffff" stroke-opacity="0.65" stroke-width="2" stroke-dasharray="4 4" />
          <text x="1468" y="${y + 46}" text-anchor="end" fill="${color}" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="700">${competencia.score === null ? "—" : score}</text>
        </g>`;
    })
    .join("");

  const focos = prioridades
    .map((competencia, indice) => {
      const x = 620 + indice * 296;
      const color = COLORES[competencia.estado] ?? COLORES["Sin evaluar"];
      return `
        <g>
          <rect x="${x}" y="757" width="276" height="91" rx="24" fill="#ffffff" fill-opacity="0.06" stroke="#ffffff" stroke-opacity="0.1" />
          <rect x="${x}" y="757" width="6" height="91" rx="3" fill="${color}" />
          <text x="${x + 24}" y="787" fill="#ffffff" fill-opacity="0.48" font-family="Arial, Helvetica, sans-serif" font-size="13" font-weight="700" letter-spacing="1">PRIORIDAD 0${indice + 1} · ${escaparXml(competencia.codigo)}</text>
          <text x="${x + 24}" y="814" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="19" font-weight="700">${escaparXml(acortar(competencia.nombre, 22))}</text>
          <text x="${x + 24}" y="836" fill="#ffffff" fill-opacity="0.75" font-family="Arial, Helvetica, sans-serif" font-size="14">${escaparXml(competencia.texto)}</text>
        </g>`;
    })
    .join("");

  const puntosConDatos = trayectoria.filter((punto) => punto.score !== null);
  const tx = (indice: number) => 112 + indice * (350 / Math.max(1, trayectoria.length - 1));
  const ty = (score: number) => 805 - (score / 100) * 65;
  const lineaTrayectoria = puntosConDatos
    .map((punto, indice) => `${indice === 0 ? "M" : "L"} ${tx(punto.numero - 1)} ${ty(punto.score ?? 0)}`)
    .join(" ");
  const nodosTrayectoria = trayectoria.map((punto) => {
    const x = tx(punto.numero - 1);
    if (punto.score === null) {
      return `<circle cx="${x}" cy="805" r="7" fill="#ffffff" fill-opacity="0.13" /><text x="${x}" y="837" text-anchor="middle" fill="#ffffff" fill-opacity="0.38" font-family="Arial, Helvetica, sans-serif" font-size="14" font-weight="700">R${punto.numero}</text>`;
    }
    return `<circle cx="${x}" cy="${ty(punto.score)}" r="10" fill="#10131b" stroke="${colorPromedio}" stroke-width="5" /><text x="${x}" y="${ty(punto.score) - 17}" text-anchor="middle" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="17" font-weight="700">${Math.round(punto.score)}</text><text x="${x}" y="837" text-anchor="middle" fill="#ffffff" fill-opacity="0.62" font-family="Arial, Helvetica, sans-serif" font-size="14" font-weight="700">R${punto.numero}</text>`;
  }).join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
  <svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
    <defs>
      <linearGradient id="base" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#0b0e15" /><stop offset=".55" stop-color="#15121a" /><stop offset="1" stop-color="#111925" /></linearGradient>
      <radialGradient id="fondo1" cx="0" cy="0" r="1" gradientTransform="translate(1460 30) rotate(135) scale(760 570)">
        <stop stop-color="#b23a4a" stop-opacity="0.5" />
        <stop offset="1" stop-color="#b23a4a" stop-opacity="0" />
      </radialGradient>
      <radialGradient id="fondo2" cx="0" cy="0" r="1" gradientTransform="translate(60 880) rotate(-38) scale(760 500)">
        <stop stop-color="#276d81" stop-opacity="0.46" />
        <stop offset="1" stop-color="#276d81" stop-opacity="0" />
      </radialGradient>
      <filter id="sombra" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="24" stdDeviation="32" flood-opacity="0.34" /></filter>
      <filter id="brillo" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="13" /></filter>
    </defs>
    <rect width="1600" height="900" rx="44" fill="url(#base)" />
    <rect width="1600" height="900" rx="44" fill="url(#fondo1)" />
    <rect width="1600" height="900" rx="44" fill="url(#fondo2)" />
    <rect x="50" y="40" width="1500" height="820" rx="38" fill="#ffffff" fill-opacity="0.018" stroke="#ffffff" stroke-opacity="0.085" />
    <text x="90" y="91" fill="#f0a4b2" font-family="Arial, Helvetica, sans-serif" font-size="17" font-weight="700" letter-spacing="3">COMUNIDADES ACADÉMICAS · ${preliminar ? "RESULTADO PRELIMINAR" : "RESULTADO DEL NIVEL"}</text>
    <text x="90" y="139" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="37" font-weight="700">${escaparXml(acortar(nombreNivel, 34))}</text>
    <text x="1510" y="95" text-anchor="end" fill="#ffffff" fill-opacity="0.72" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="700">${escaparXml(reunion)}</text>
    <text x="1510" y="128" text-anchor="end" fill="#ffffff" fill-opacity="0.42" font-family="Arial, Helvetica, sans-serif" font-size="16">${escaparXml(ciclo)} · ${escaparXml(periodo)}</text>

    <circle cx="283" cy="340" r="128" fill="none" stroke="#ffffff" stroke-opacity="0.075" stroke-width="28" />
    ${promedio !== null && promedio > 0 ? `<circle cx="283" cy="340" r="128" fill="none" stroke="${colorPromedio}" stroke-width="28" stroke-linecap="round" pathLength="100" stroke-dasharray="${promedio} ${100 - promedio}" transform="rotate(-90 283 340)" />` : ""}
    <circle cx="283" cy="340" r="92" fill="#ffffff" fill-opacity="0.035" stroke="#ffffff" stroke-opacity="0.08" />
    <text x="283" y="337" text-anchor="middle" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="72" font-weight="700">${promedio ?? "—"}</text>
    <text x="283" y="371" text-anchor="middle" fill="#ffffff" fill-opacity="0.72" font-family="Arial, Helvetica, sans-serif" font-size="15" font-weight="700" letter-spacing="1.4">PROMEDIO · META ${meta}</text>
    <text x="283" y="398" text-anchor="middle" fill="#ffffff" fill-opacity="0.62" font-family="Arial, Helvetica, sans-serif" font-size="15">${alcance}</text>
    <text x="90" y="525" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="39" font-weight="700">${lineasVeredicto}</text>
    <rect x="90" y="624" width="205" height="58" rx="20" fill="#ffffff" fill-opacity="0.06" stroke="#ffffff" stroke-opacity="0.09" />
    <text x="116" y="650" fill="#ffffff" fill-opacity="0.44" font-family="Arial, Helvetica, sans-serif" font-size="12" font-weight="700" letter-spacing="1.5">LOGRADAS</text>
    <text x="266" y="662" text-anchor="end" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="29" font-weight="700">${logradas}/${evaluadas}</text>
    <rect x="310" y="624" width="205" height="58" rx="20" fill="#ffffff" fill-opacity="0.06" stroke="#ffffff" stroke-opacity="0.09" />
    <text x="336" y="647" fill="#ffffff" fill-opacity="0.73" font-family="Arial, Helvetica, sans-serif" font-size="12" font-weight="700">DOCENTES</text>
    <text x="336" y="673" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="21" font-weight="700">${cobertura.completos}/${cobertura.esperados}</text>
    <text x="485" y="672" text-anchor="end" fill="#ffffff" fill-opacity="0.73" font-family="Arial, Helvetica, sans-serif" font-size="13">completaron</text>

    <text x="90" y="714" fill="#ffffff" fill-opacity="0.42" font-family="Arial, Helvetica, sans-serif" font-size="13" font-weight="700" letter-spacing="1.7">TRAYECTORIA DEL ${escaparXml(periodo.toUpperCase())}</text>
    <line x1="102" y1="${ty(meta)}" x2="472" y2="${ty(meta)}" stroke="#ffffff" stroke-opacity="0.32" stroke-width="1.5" stroke-dasharray="7 7" />
    ${puntosConDatos.length > 1 ? `<path d="${lineaTrayectoria}" fill="none" stroke="${colorPromedio}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" />` : ""}
    ${nodosTrayectoria}

    <text x="620" y="171" fill="#ffffff" fill-opacity="0.42" font-family="Arial, Helvetica, sans-serif" font-size="14" font-weight="700" letter-spacing="1.8">PERFIL DE COMPETENCIAS</text>
    <text x="1468" y="171" text-anchor="end" fill="#ffffff" fill-opacity="0.42" font-family="Arial, Helvetica, sans-serif" font-size="14">La marca punteada indica la meta ${meta}</text>
    ${filasCompetencias}
    ${focos}
    <text x="90" y="878" fill="#ffffff" fill-opacity="0.65" font-family="Arial, Helvetica, sans-serif" font-size="14">${acta ? "Acta subida" : "Acta pendiente"}</text>
    <text x="1510" y="878" text-anchor="end" fill="#ffffff" fill-opacity="0.3" font-family="Arial, Helvetica, sans-serif" font-size="13">Universidad Autónoma de Chile · Psicología</text>
  </svg>`;
}

export function AccionesMaterial(props: Props) {
  const [estado, setEstado] = useState("");
  const baseNombre = limpiarNombre(`${props.nombreNivel}-${props.reunion}`) || "resultados-del-nivel";

  function descargarCsv() {
    const encabezado = [
      "Nivel",
      "Reunión",
      "Código",
      "Competencia",
      "Tipo de dato",
      "Evidencia",
      "Puntaje",
      "Meta",
      "Brecha",
      "Estado",
      "Cambio desde línea base",
      "Docentes que evaluaron",
      "Docentes esperados",
      "Menciones como foco",
      "Disenso",
    ];
    const filas: Array<Array<string | number | null>> = [];

    for (const competencia of props.competencias) {
      filas.push([
        props.nombreNivel,
        props.reunion,
        competencia.codigo,
        competencia.nombre,
        "Competencia",
        competencia.foco,
        competencia.score === null ? null : Math.round(competencia.score),
        props.meta,
        competencia.brecha,
        competencia.estado,
        competencia.cambio === null ? null : Math.round(competencia.cambio),
        competencia.docentesQueEvaluaron,
        competencia.docentesEsperados,
        competencia.indicadores.reduce((total, indicador) => total + indicador.focosMarcados, 0),
        competencia.indicadores.some((i) => i.disenso) ? "Sí" : "No",
      ]);
      competencia.indicadores.forEach((indicador, indice) => {
        filas.push([
          props.nombreNivel,
          props.reunion,
          competencia.codigo,
          competencia.nombre,
          `Evidencia ${indice + 1}`,
          indicador.texto,
          indicador.score === null ? null : Math.round(indicador.score),
          props.meta,
          indicador.score === null ? null : Math.max(0, props.meta - Math.round(indicador.score)),
          indicador.estado,
          null,
          competencia.docentesQueEvaluaron,
          competencia.docentesEsperados,
          indicador.focosMarcados,
          indicador.disenso ? "Sí" : "No",
        ]);
      });
    }

    const csv = [encabezado, ...filas]
      .map((fila) => fila.map(protegerCsv).join(";"))
      .join("\r\n");
    descargar(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }), `${baseNombre}-datos.csv`);
    setEstado("Datos descargados.");
  }

  async function descargarPng() {
    setEstado("Preparando el gráfico…");
    const svg = construirGrafico(props);
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
    try {
      const imagen = new Image();
      imagen.decoding = "async";
      await new Promise<void>((resolve, reject) => {
        imagen.onload = () => resolve();
        imagen.onerror = () => reject(new Error("No se pudo preparar el gráfico."));
        imagen.src = url;
      });
      const lienzo = document.createElement("canvas");
      lienzo.width = 1600;
      lienzo.height = 900;
      const contexto = lienzo.getContext("2d");
      if (!contexto) throw new Error("No se pudo preparar el gráfico.");
      contexto.drawImage(imagen, 0, 0, 1600, 900);
      const png = await new Promise<Blob>((resolve, reject) => {
        lienzo.toBlob((archivo) => (archivo ? resolve(archivo) : reject(new Error("No se pudo crear el archivo."))), "image/png", 1);
      });
      descargar(png, `${baseNombre}-grafico.png`);
      setEstado("Gráfico descargado.");
    } catch {
      setEstado("No pudimos crear la imagen. Inténtalo nuevamente.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function guardarPdf() {
    setEstado("En la ventana que se abrirá, elige “Guardar como PDF”.");
    if (document.fonts?.ready) await document.fonts.ready;
    const imagenesPendientes = Array.from(document.images).filter((imagen) => !imagen.complete);
    await Promise.all(
      imagenesPendientes.map(
        (imagen) => new Promise<void>((resolve) => {
          imagen.addEventListener("load", () => resolve(), { once: true });
          imagen.addEventListener("error", () => resolve(), { once: true });
        }),
      ),
    );
    window.print();
  }

  return (
    <div className="report-toolbar sticky top-0 z-50 border-b border-black/10 bg-white/95 px-4 py-3 shadow-sm backdrop-blur-xl sm:px-7">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[#111318]">Material para la reunión</p>
          <p className="text-xs text-[#606773]">Elige el formato que necesitas.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={guardarPdf} className="rounded-full bg-[#111318] px-4 py-2.5 text-sm font-medium text-white transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111318]">
            Guardar presentación en PDF
          </button>
          <button type="button" onClick={descargarPng} className="rounded-full border border-black/12 bg-white px-4 py-2.5 text-sm font-medium text-[#111318] transition-colors hover:bg-[#f3f4f6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111318]">
            Descargar resumen como imagen
          </button>
          <button type="button" onClick={descargarCsv} className="rounded-full border border-black/12 bg-white px-4 py-2.5 text-sm font-medium text-[#111318] transition-colors hover:bg-[#f3f4f6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111318]">
            Descargar datos CSV
          </button>
        </div>
        <p aria-live="polite" className="w-full text-right text-xs text-[#606773] empty:hidden">{estado}</p>
      </div>
    </div>
  );
}
