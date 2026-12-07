import test from "node:test";
import assert from "node:assert/strict";
import { avanceDocente, coberturaReunion, hayDisensoEntreDocentes, indexarRespuestas } from "./avance-reunion";

test("una respuesta repetida o de un vínculo antiguo no completa dos asignaturas", () => {
  const asignaciones = [
    { asignaturaId: "a", competenciaIds: ["c1"] },
    { asignaturaId: "b", competenciaIds: ["c2"] },
  ];
  const primerEnvio = { docenteId: "d", asignaturaId: "a", competenciaId: "c1" };
  const antigua = { docenteId: "d", asignaturaId: "b", competenciaId: "antigua" };
  const respuestas = indexarRespuestas([primerEnvio, primerEnvio, antigua]);
  const parcial = avanceDocente(asignaciones, respuestas.get("d"));
  assert.deepEqual(parcial, { esperadas: 2, respondidas: 1, completo: false });

  const todas = indexarRespuestas([primerEnvio, { docenteId: "d", asignaturaId: "b", competenciaId: "c2" }]);
  assert.deepEqual(coberturaReunion([avanceDocente(asignaciones, todas.get("d")), avanceDocente([])]), { esperados: 1, completos: 1 });
});

test("el disenso requiere dos personas con juicios opuestos", () => {
  assert.equal(hayDisensoEntreDocentes(new Set(["a"]), new Set(["a"])), false);
  assert.equal(hayDisensoEntreDocentes(new Set(["a"]), new Set(["b"])), true);
});
