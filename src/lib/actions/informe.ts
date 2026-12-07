"use server";

import { revalidatePath } from "next/cache";
import { createHash } from "node:crypto";
import type { Diagnostico } from "@/lib/diagnostico";
import { prisma } from "@/lib/prisma";
import { requireCoordinador } from "@/lib/require-coordinador";
import { construirDiagnostico } from "@/lib/diagnostico";
import { construirPrompt, generarInforme, FaltaApiKey, MODELO, VERSION_PROMPT } from "@/lib/ai/informe";
import { VERSION_EVIDENCIA } from "@/lib/ai/evidencia-pedagogica";

export type EstadoGeneracion = { error?: string } | undefined;

function huellaDelInforme(diagnostico: Diagnostico, actas: { nombre: string; url: string }[]) {
  return createHash("sha256")
    .update(construirPrompt(diagnostico, actas))
    .update(JSON.stringify(actas.map((acta) => acta.url)))
    .digest("hex");
}

export async function generarInformeDelNivel(
  nivelId: string,
  _prev: EstadoGeneracion,
  _formData: FormData
): Promise<EstadoGeneracion> {
  const user = await requireCoordinador();

  const diagnostico = await construirDiagnostico(nivelId, user.id);
  if (!diagnostico) return { error: "No encontramos ese nivel." };
  if (!diagnostico.reunionActual) {
    return { error: "Este nivel no tiene una reunión en curso." };
  }
  if (diagnostico.totalVotos === 0) {
    return {
      error:
        "Todavía no hay evaluaciones en esta reunión. Comparte el enlace con los docentes y vuelve cuando hayan respondido.",
    };
  }

  const incluirActa = _formData.get("incluirActa") === "si";
  if (!incluirActa) {
    return { error: "Confirma que quieres incluir el acta para combinarla con las respuestas docentes." };
  }
  const actas = await prisma.acta.findMany({
    where: { reunionId: diagnostico.reunionActual.id },
    select: { nombreArchivo: true, url: true },
    orderBy: { createdAt: "desc" },
  });
  if (actas.length === 0) {
    return { error: "Sube el acta de esta reunión antes de generar el análisis." };
  }

  const actasParaAnalisis = actas.map((a) => ({ nombre: a.nombreArchivo, url: a.url }));
  const huellaEntrada = huellaDelInforme(diagnostico, actasParaAnalisis);
  const registro = await prisma.informe.create({
    data: {
      nivelId,
      reunionId: diagnostico.reunionActual.id,
      modelo: MODELO,
      versionPrompt: VERSION_PROMPT,
      versionEvidencia: VERSION_EVIDENCIA,
      huellaEntrada,
    },
  });

  try {
    const contenido = await generarInforme(
      diagnostico,
      actasParaAnalisis
    );
    await prisma.informe.update({
      where: { id: registro.id },
      data: { estado: "LISTO", contenido },
    });
  } catch (e) {
    const mensaje =
      e instanceof FaltaApiKey
        ? "Falta configurar GEMINI_API_KEY en las variables de entorno."
        : e instanceof Error
          ? e.message
          : "Error inesperado al generar el informe.";
    await prisma.informe.update({
      where: { id: registro.id },
      data: { estado: "ERROR", error: mensaje },
    });
    revalidatePath(`/niveles/${nivelId}/resultados`);
    return { error: mensaje };
  }

  revalidatePath(`/niveles/${nivelId}/resultados`);
}

/** Devuelve el informe solo si corresponde a la evidencia que se está mostrando. */
export async function informeVigente(diagnostico: Diagnostico) {
  const user = await requireCoordinador();
  const reunionId = diagnostico.reunionActual?.id;
  if (!reunionId) return null;

  const [informe, actas] = await Promise.all([
    prisma.informe.findFirst({
      where: { nivelId: diagnostico.nivel.id, reunionId, nivel: { coordinadorId: user.id } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.acta.findMany({
      where: { reunionId, reunion: { nivel: { coordinadorId: user.id } } },
      select: { nombreArchivo: true, url: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  if (!informe) return null;
  const huella = huellaDelInforme(diagnostico, actas.map((a) => ({ nombre: a.nombreArchivo, url: a.url })));
  return { ...informe, vigente: informe.huellaEntrada === huella && informe.versionPrompt === VERSION_PROMPT && informe.versionEvidencia === VERSION_EVIDENCIA };
}
