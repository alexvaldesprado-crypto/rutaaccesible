import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { tokenBearer, type VerificarToken } from "../auth/jwt.js";
import type { Limitador } from "../limite/limitador.js";
import { hashCorto } from "../lib/privacidad.js";
import { fallo } from "../lib/resultado.js";
import type { EntradaTurno, Emitir } from "./turno.js";

export const MAX_MENSAJE = 1_000;

export const peticionChat = z.object({
  sesion_id: z.uuid(),
  mensaje: z.string().trim().min(1).max(MAX_MENSAJE),
  ubicacion: z
    .object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
    .optional(),
});

export type EjecutarTurno = (entrada: EntradaTurno, emitir: Emitir) => Promise<void>;

/**
 * POST /api/chat (spec.md §6): SSE con token, tool, confirmacion, fin y error. Auth opcional:
 * sin JWT el agente responde, pero no puede proponer reportes. 10 mensajes/min y 100/día por sesión.
 */
export function rutaChat(deps: {
  turno: EjecutarTurno;
  verificar: VerificarToken;
  limiteMinuto: Limitador;
  limiteDia: Limitador;
}): Hono {
  return new Hono().post("/", async (c) => {
    const cuerpo = peticionChat.safeParse(await c.req.json().catch(() => null));
    if (!cuerpo.success) {
      return c.json(
        fallo(
          "parametros_invalidos",
          `Revisa sesion_id y el mensaje (1 a ${MAX_MENSAJE} caracteres).`,
        ),
        400,
      );
    }
    const jwt = tokenBearer(c.req.header("authorization"));
    const usuario = jwt ? await deps.verificar(jwt) : null;
    if (jwt && !usuario) {
      return c.json(fallo("no_autenticado", "Tu sesión no es válida. Vuelve a abrir la app."), 401);
    }

    const clave = `sesion:${hashCorto(cuerpo.data.sesion_id)}`;
    for (const [limite, mensaje] of [
      [deps.limiteMinuto, "Enviaste muchos mensajes seguidos. Espera un momento."],
      [deps.limiteDia, "Llegaste al máximo de mensajes por hoy. Mañana puedes seguir."],
    ] as const) {
      const r = await limite(clave);
      if (!r.permitido) {
        c.header(
          "Retry-After",
          String(Math.max(1, Math.ceil((r.reinicioMs - Date.now()) / 1_000))),
        );
        return c.json(fallo("demasiadas_solicitudes", mensaje), 429);
      }
    }

    c.header("Cache-Control", "no-store");
    return streamSSE(c, async (stream) => {
      await deps.turno(
        {
          sesionId: cuerpo.data.sesion_id,
          usuarioId: usuario?.id ?? null,
          mensaje: cuerpo.data.mensaje,
          ubicacion: cuerpo.data.ubicacion,
        },
        async ({ tipo, ...datos }) => {
          await stream.writeSSE({ event: tipo, data: JSON.stringify(datos) });
        },
      );
    });
  });
}
