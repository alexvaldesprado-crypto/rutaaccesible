import type { Dependencias } from "../crear-app.js";
import type { RepositorioEstacionamientos } from "../estacionamientos/repositorio.js";
import { propuestasEnMemoria } from "../agente/propuestas.js";
import { sinLimite } from "../limite/limitador.js";

const repoVacio: RepositorioEstacionamientos = {
  buscar: async () => [],
  detalle: async () => null,
};

/** Dependencias falsas para tests: sin red, sin base, sin rate limit. */
export function depsDePrueba(cambios: Partial<Dependencias> = {}): Dependencias {
  return {
    checks: { db: async () => "ok", redis: async () => "ok", llm: async () => "ok" },
    estacionamientos: repoVacio,
    limitePublico: sinLimite,
    reportes: { crear: async () => ({ tipo: "plaza_inexistente" }) },
    verificarToken: async () => null,
    limiteReportes: sinLimite,
    preguntarGuia: async () => ({
      ok: true,
      datos: { respuesta: "Respuesta de prueba.", citas: [] },
      modo: "hibrido",
      cache: false,
    }),
    turnoChat: async (_e, emitir) => {
      await emitir({ tipo: "token", texto: "Hola." });
      await emitir({ tipo: "fin", intencion: "charla", iteraciones: 0, citas: [] });
    },
    propuestas: propuestasEnMemoria(),
    limiteChatMinuto: sinLimite,
    limiteChatDia: sinLimite,
    metro: { listar: async () => [], cercanas: async () => [] },
    guia: {
      lugares: async () => [],
      ruta: async () => ({ duracion_min: 10, distancia_km: 3.2, fuente: "estimacion" }),
    },
    ...cambios,
  };
}
