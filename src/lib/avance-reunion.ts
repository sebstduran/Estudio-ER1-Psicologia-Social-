type Respuesta = { docenteId: string; asignaturaId: string; competenciaId: string };
type Asignacion = { asignaturaId: string; competenciaIds: readonly string[] };

export function claveRespuesta(asignaturaId: string, competenciaId: string) {
  return `${asignaturaId}:${competenciaId}`;
}

export function indexarRespuestas(evaluaciones: readonly Respuesta[]) {
  const porDocente = new Map<string, Set<string>>();
  for (const { docenteId, asignaturaId, competenciaId } of evaluaciones) {
    const respondidas = porDocente.get(docenteId) ?? new Set<string>();
    respondidas.add(claveRespuesta(asignaturaId, competenciaId));
    porDocente.set(docenteId, respondidas);
  }
  return porDocente;
}

export function avanceDocente(asignaciones: readonly Asignacion[], respuestas?: ReadonlySet<string>) {
  let esperadas = 0;
  let respondidas = 0;
  for (const { asignaturaId, competenciaIds } of asignaciones) {
    esperadas += competenciaIds.length;
    for (const competenciaId of competenciaIds) {
      if (respuestas?.has(claveRespuesta(asignaturaId, competenciaId))) respondidas += 1;
    }
  }
  return { esperadas, respondidas, completo: esperadas > 0 && respondidas === esperadas };
}

export function coberturaReunion(
  participacion: ReadonlyArray<Pick<ReturnType<typeof avanceDocente>, "esperadas" | "completo">>,
) {
  const habilitados = participacion.filter((docente) => docente.esperadas > 0);
  return { esperados: habilitados.length, completos: habilitados.filter((docente) => docente.completo).length };
}

export function hayDisensoEntreDocentes(logrados: ReadonlySet<string>, incipientes: ReadonlySet<string>) {
  if (logrados.size === 0 || incipientes.size === 0) return false;
  return logrados.size > 1 || incipientes.size > 1 || !incipientes.has([...logrados][0]);
}
