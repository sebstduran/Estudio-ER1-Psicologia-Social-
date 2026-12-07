"use client";

import { useState, useSyncExternalStore } from "react";
import { Button, CLASE_ROTULO } from "@/components/ui";

const sinSuscripcion = () => () => {};
const enCliente = () => window.location.origin;
const enServidor = () => "";

export type EnlaceDocente = {
  id: string;
  nombre: string;
  token: string;
  asignaturas: string[];
  respondio: boolean;
  parcial: boolean;
  habilitado: boolean;
};

export function EnlaceDocentes({ nivelId, enlaces }: { nivelId: string; enlaces: EnlaceDocente[] }) {
  const origen = useSyncExternalStore(sinSuscripcion, enCliente, enServidor);
  const [copiado, setCopiado] = useState<string | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const habilitados = enlaces.filter((enlace) => enlace.habilitado);
  const respondieron = habilitados.filter((enlace) => enlace.respondio).length;
  const sinPreguntas = enlaces.length - habilitados.length;
  const porcentaje = habilitados.length > 0 ? Math.round((respondieron / habilitados.length) * 100) : 0;
  const ordenados = enlaces.toSorted((a, b) => {
    const estado = (enlace: EnlaceDocente) => !enlace.habilitado ? 2 : enlace.respondio ? 1 : 0;
    return estado(a) - estado(b);
  });

  function urlDe(token: string) {
    return origen ? `${origen}/evaluar/${nivelId}?acceso=${encodeURIComponent(token)}` : "";
  }

  async function copiar(id: string, url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setFallo(null);
      setCopiado(id);
      setTimeout(() => setCopiado(null), 2000);
    } catch {
      setFallo(id);
    }
  }

  return (
    <div>
      <div className="mb-5 grid gap-4 rounded-2xl border border-border bg-surface-muted/55 p-4 sm:grid-cols-[1fr_auto] sm:items-center sm:p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <p className={CLASE_ROTULO}>RESPUESTAS DEL EQUIPO</p>
            <span className={`rounded-full px-2.5 py-1 text-[0.68rem] font-semibold ${respondieron === habilitados.length && habilitados.length > 0 ? "bg-logrado-tint text-logrado" : "bg-proceso-tint text-proceso"}`}>
              {respondieron === habilitados.length && habilitados.length > 0 ? "Equipo completo" : `${habilitados.length - respondieron} pendientes`}
            </span>
            {sinPreguntas > 0 && <span className="rounded-full bg-surface px-2.5 py-1 text-[0.68rem] font-semibold text-muted">{sinPreguntas} sin preguntas</span>}
          </div>
          <p className="mt-2 text-sm text-muted">
            Copia cada acceso y envíalo por WhatsApp o correo. No pide cuenta ni contraseña.
          </p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-border/75">
            <div className="h-full rounded-full bg-logrado transition-[width]" style={{ width: `${porcentaje}%` }} />
          </div>
        </div>
        <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">
          {respondieron}<span className="text-base font-normal text-muted">/{habilitados.length}</span>
        </p>
      </div>

      <ul className="grid gap-3">
        {ordenados.map((enlace) => {
          const url = urlDe(enlace.token);
          return (
            <li key={enlace.id} className={`grid min-w-0 gap-4 rounded-2xl border p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-5 ${!enlace.habilitado ? "border-border bg-surface-muted/55" : enlace.respondio ? "border-logrado-line/70 bg-logrado-tint/35" : "border-proceso-line/80 bg-proceso-tint/25"}`}>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold">{enlace.nombre}</p>
                  <span className={`rounded-full px-2 py-0.5 text-[0.64rem] font-semibold ${!enlace.habilitado ? "bg-border text-muted" : enlace.respondio ? "bg-logrado text-white" : "bg-proceso text-white"}`}>
                    {!enlace.habilitado ? "Sin preguntas" : enlace.respondio ? "Completó" : enlace.parcial ? "Incompleto" : "Pendiente"}
                  </span>
                </div>
                <p className="mt-1 truncate text-xs text-muted-2">
                  {enlace.asignaturas.join(" · ") || "Sin asignatura asignada"}
                </p>
                {!enlace.habilitado && <p className="mt-2 text-xs text-muted">Asígnale una asignatura vinculada a competencias para generar sus preguntas.</p>}
                {enlace.habilitado && fallo === enlace.id && <p className="mt-2 text-xs text-incipiente">No se pudo copiar. Ábrelo y copia la dirección del navegador.</p>}
              </div>
              <div className="flex w-full items-center gap-2 sm:w-auto">
                {!enlace.habilitado ? (
                  <a href={`/niveles/${nivelId}/configurar/docentes`} className="w-full rounded-full border border-border-strong bg-surface px-4 py-2 text-center text-xs font-medium text-foreground transition-colors hover:border-foreground/30 sm:w-auto">Asignar asignatura</a>
                ) : (<>
                <Button type="button" size="sm" variant={enlace.respondio ? "secondary" : "primary"} className="flex-1 sm:flex-none" onClick={() => copiar(enlace.id, url)}>
                  {copiado === enlace.id ? "Enlace copiado ✓" : enlace.respondio ? "Copiar de nuevo" : "Copiar enlace"}
                </Button>
                <a href={url} target="_blank" rel="noreferrer" className="shrink-0 rounded-full border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-muted transition-colors hover:border-foreground/30 hover:text-foreground">
                  Abrir
                </a>
                </>)}
              </div>
            </li>
          );
        })}
      </ul>

      {enlaces.length === 0 && (
        <p className="rounded-xl bg-surface-muted px-4 py-3 text-sm text-muted">
          Agrega al menos un docente para crear los enlaces.
        </p>
      )}
    </div>
  );
}
