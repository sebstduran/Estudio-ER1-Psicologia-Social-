import assert from "node:assert/strict";
import test from "node:test";
import { compararConLineaBase, lecturaDelNivel, type CompetenciaDiagnostico } from "./diagnostico";
import {
  amplitudDeEvidencia,
  clasificar,
  hayDisenso,
  normalizarJuicio,
  scoreDe,
  totalRespuestas,
} from "./diagnostico";

test("calcula puntaje y cortes institucionales", () => {
  assert.equal(scoreDe({ LOGRADO: 1, EN_PROCESO: 1, INCIPIENTE: 0, NO_TRABAJADO: 4 }), 75);
  assert.equal(clasificar(39.99), "CRITICO");
  assert.equal(clasificar(40), "EN_RIESGO");
  assert.equal(clasificar(70), "CONSOLIDADO");
});

test("separa disenso de bajo logro", () => {
  assert.equal(hayDisenso({ LOGRADO: 1, EN_PROCESO: 0, INCIPIENTE: 1, NO_TRABAJADO: 0 }), true);
  assert.equal(hayDisenso({ LOGRADO: 0, EN_PROCESO: 0, INCIPIENTE: 3, NO_TRABAJADO: 0 }), false);
});

test("presenta como limitada una sola mirada profesional", () => {
  assert.equal(amplitudDeEvidencia(1, 1), "LIMITADA");
  assert.equal(amplitudDeEvidencia(2, 2), "AMPLIA");
  assert.equal(amplitudDeEvidencia(1, 4), "LIMITADA");
  assert.equal(amplitudDeEvidencia(0, 4), "SIN_EVIDENCIA");
});

test("da el mismo peso a la rúbrica anterior y al nuevo pulso", () => {
  const pulso = normalizarJuicio(["EN_PROCESO", "EN_PROCESO", "EN_PROCESO"]);
  const detalle = normalizarJuicio(["LOGRADO", "LOGRADO", "INCIPIENTE"]);

  assert.equal(totalRespuestas(pulso), 1);
  assert.equal(scoreDe(pulso), 50);
  assert.equal(totalRespuestas(detalle), 1);
  assert.ok(Math.abs((scoreDe(detalle) ?? 0) - 66.6666666667) < 0.001);
});
test("el cierre compara solo las competencias observadas en ambas reuniones", () => {
  const c = (score: number | null, delta: number | null, severidad: CompetenciaDiagnostico["severidad"]) =>
    ({ score, delta, severidad, indicadoresConDisenso: 0 }) as CompetenciaDiagnostico;
  const competencias = [c(80, 10, "CONSOLIDADO"), c(60, 20, "EN_RIESGO"), c(90, null, "CONSOLIDADO"), c(null, null, "SIN_DATOS")];
  assert.deepEqual(compararConLineaBase(competencias), { puntos: 15, competencias: 2 });
  assert.equal(lecturaDelNivel(competencias).titulo, "Hay competencias por fortalecer");
  assert.equal(lecturaDelNivel([competencias[0], competencias[3]]).titulo, "Las evaluadas están en la meta");
  assert.equal(lecturaDelNivel([competencias[3]]).promedio, null);
});
