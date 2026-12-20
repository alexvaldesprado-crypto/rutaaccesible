import { Hono } from "hono";
import { z } from "zod";
import { tokenBearer, type VerificarToken } from "../auth/jwt.js";
import type { Limitador } from "../limite/limitador.js";
import { hashCorto } from "../lib/privacidad.js";
import { fallo } from "../lib/resultado.js";
import { reportePublico } from "../reportes/esquemas.js";
import type { RepositorioReportes } from "../reportes/repositorio.js";
import type { AlmacenPropuestas } from "./propuestas.js";

export const peticionConfirmar = z.object({
  sesion_id: z.uuid(),
  token: z.uuid(),
  decision: z.enum(["confirmar", "cancelar"]),
});

/**
 * POST /api/agent/confirm (regla 4): el ÚNICO lugar donde una propuesta del agente se convierte en
 * reporte. Exige el JWT del mismo usuario y la misma sesión que la crearon, y un token vigente,
 * que se consume (un solo uso) tanto al confirmar como al cancelar.
 */
export function rutaConfirmar(deps: {
  propuestas: AlmacenPropuestas;
  reportes: RepositorioReportes;
  verificar: VerificarToken;
  limiteReportes: Limitador;
}): Hono {
  return new Hono().post("/", async (c) => {
    const jwt = tokenBearer(c.req.header("authorization"));
    const usuario = jwt ? await deps.verificar(jwt) : null;
    if (!usuario) {
      return c.json(
        fallo("no_autenticado", "Necesitas una sesión para confirmar el reporte."),
        401,
      );
    }
    const cuerpo = peticionConfirmar.safeParse(await c.req.json().catch(() => null));
    if (!cuerpo.success) {
      return c.json(
        fallo("parametros_invalidos", "Revisa la sesión, el token y la decisión."),
        400,
      );
    }

    let propuesta;
    try {
      propuesta = await deps.propuestas.consumir(cuerpo.data.token);
    } catch {
      return c.json(
        fallo(
          "servicio_no_disponible",
          "No pudimos revisar la propuesta. Pide el reporte de nuevo.",
        ),
        503,
      );
    }
    if (!propuesta) {
      return c.json(
        fallo("propuesta_vencida", "La propuesta venció o ya se usó. Pide el reporte de nuevo."),
        410,
      );
    }
    if (propuesta.usuario_id !== usuario.id || propuesta.sesion_id !== cuerpo.data.sesion_id) {
      console.error(
        JSON.stringify({ evento: "confirmacion_ajena", usuario_hash: hashCorto(usuario.id) }),
      );
      return c.json(fallo("prohibido", "Esa propuesta no es tuya."), 403);
    }
    if (cuerpo.data.decision === "cancelar") {
      return c.json({ ok: true, decision: "cancelar" });
    }

    const lim = await deps.limiteReportes(`usuario:${hashCorto(usuario.id)}`);
    if (!lim.permitido) {
      return c.json(
        fallo(
          "demasiadas_solicitudes",
          "Llegaste al máximo de reportes por hora. Gracias por ayudar.",
        ),
        429,
      );
    }
    try {
      // El token de un uso sirve de clave de idempotencia: el mismo token nunca crea dos reportes.
      const r = await deps.reportes.crear(usuario.id, {
        estacionamiento_id: propuesta.estacionamiento_id,
        estado: propuesta.estado,
        idempotency_key: `agente:${cuerpo.data.token}`,
      });
      if (r.tipo === "plaza_inexistente") {
        return c.json(
          fallo("no_encontrado", "Ese estacionamiento ya no está en el catálogo."),
          404,
        );
      }
      if (r.tipo === "conflicto") {
        return c.json(fallo("conflicto", "Ese reporte ya se registró."), 409);
      }
      console.log(
        JSON.stringify({
          evento: "reporte_confirmado_agente",
          usuario_hash: hashCorto(usuario.id),
          estado: r.reporte.estado,
        }),
      );
      return c.json(
        { ok: true, decision: "confirmar", reporte: reportePublico.parse(r.reporte) },
        201,
      );
    } catch {
      return c.json(
        fallo("servicio_no_disponible", "No pudimos guardar tu reporte. Inténtalo de nuevo."),
        503,
      );
    }
  });
}
