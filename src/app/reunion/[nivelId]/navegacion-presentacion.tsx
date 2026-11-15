"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function NavegacionPresentacion({
  anterior,
  siguiente,
  salida,
  actual,
  total,
}: {
  anterior?: string;
  siguiente?: string;
  salida: string;
  actual: number;
  total: number;
}) {
  const router = useRouter();
  const [pantallaCompleta, setPantallaCompleta] = useState(false);

  useEffect(() => {
    const navegar = (event: KeyboardEvent) => {
      const objetivo = event.target as HTMLElement | null;
      if (
        objetivo?.isContentEditable ||
        objetivo?.tagName === "INPUT" ||
        objetivo?.tagName === "TEXTAREA" ||
        objetivo?.tagName === "SELECT"
      ) return;
      if (event.key === "ArrowLeft" && anterior) router.push(anterior);
      if (event.key === "ArrowRight") router.push(siguiente ?? salida);
    };
    const actualizarPantalla = () => setPantallaCompleta(Boolean(document.fullscreenElement));
    window.addEventListener("keydown", navegar);
    document.addEventListener("fullscreenchange", actualizarPantalla);
    return () => {
      window.removeEventListener("keydown", navegar);
      document.removeEventListener("fullscreenchange", actualizarPantalla);
    };
  }, [anterior, router, salida, siguiente]);

  async function alternarPantalla() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setPantallaCompleta(false);
    }
  }

  return (
    <footer className="flex items-center justify-between gap-4 border-t border-black/8 bg-[#111318] px-5 py-4 text-white sm:px-10">
      {anterior ? (
        <button type="button" onClick={() => router.push(anterior)} className="rounded-full px-3 py-2 text-sm text-white/55 transition-colors hover:bg-white/8 hover:text-white">
          ← Atrás
        </button>
      ) : <span className="w-16" />}

      <div className="flex items-center gap-4">
        <button type="button" onClick={alternarPantalla} className="hidden rounded-full border border-white/12 px-3 py-1.5 text-xs text-white/58 transition-colors hover:bg-white/8 hover:text-white sm:inline-flex">
          {pantallaCompleta ? "Salir de pantalla completa" : "Pantalla completa"}
        </button>
        <div className="flex gap-1.5" aria-label={`Pantalla ${actual + 1} de ${total}`}>
          {Array.from({ length: total }, (_, indice) => (
            <span key={indice} className={`h-1.5 rounded-full transition-all ${indice === actual ? "w-6 bg-white" : "w-1.5 bg-white/20"}`} />
          ))}
        </div>
      </div>

      <button type="button" onClick={() => router.push(siguiente ?? salida)} className="rounded-full bg-white px-5 py-2.5 text-sm font-medium text-[#111318] transition-transform hover:-translate-y-0.5">
        {siguiente ? "Siguiente →" : "Terminar"}
      </button>
    </footer>
  );
}
