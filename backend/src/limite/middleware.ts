import type { Context, MiddlewareHandler } from "hono";
import { fallo } from "../lib/resultado.js";
import { hashCorto } from "../lib/privacidad.js";
import type { Limitador } from "./limitador.js";

/** IP del cliente detrás del proxy de Vercel (primer valor de x-forwarded-for). */
export function ipCliente(c: Context): string {
  const reenviada = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
  return reenviada || c.req.header("x-real-ip") || "desconocida";
}

/** Rate limit por IP (la IP se guarda hasheada en Redis, nunca en claro). */
export function limitePorIp(limitador: Limitador): MiddlewareHandler {
  return async (c, next) => {
    const r = await limitador(`ip:${hashCorto(ipCliente(c))}`);
    if (!r.permitido) {
      const segundos = Math.max(1, Math.ceil((r.reinicioMs - Date.now()) / 1_000));
      c.header("Retry-After", String(segundos));
      return c.json(
        fallo("demasiadas_solicitudes", "Hiciste muchas consultas seguidas. Espera un momento."),
        429,
      );
    }
    await next();
  };
}
