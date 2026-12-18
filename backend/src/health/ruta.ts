import { Hono } from "hono";
import { z } from "zod";
import { versionCompleta } from "../version.js";
import type { ChecksSalud, EstadoCheck } from "./checks.js";

const estadoCheck = z.enum(["ok", "error", "no_configurado"]);

/** Contrato de GET /api/health (spec.md §6). */
export const respuestaSalud = z.object({
  status: z.enum(["ok", "degradado"]),
  version: z.string(),
  checks: z.object({ db: estadoCheck, redis: estadoCheck, llm: estadoCheck }),
});
export type RespuestaSalud = z.infer<typeof respuestaSalud>;

export function evaluarSalud(
  checks: Record<keyof ChecksSalud, EstadoCheck>,
  version: string,
): { cuerpo: RespuestaSalud; http: 200 | 503 } {
  const todoOk = Object.values(checks).every((e) => e === "ok");
  return {
    cuerpo: { status: todoOk ? "ok" : "degradado", version, checks },
    http: checks.db === "ok" ? 200 : 503,
  };
}

export function rutaSalud(checks: ChecksSalud): Hono {
  return new Hono().get("/", async (c) => {
    const [db, redis, llm] = await Promise.all([checks.db(), checks.redis(), checks.llm()]);
    const { cuerpo, http } = evaluarSalud({ db, redis, llm }, versionCompleta());
    c.header("Cache-Control", "no-store");
    return c.json(respuestaSalud.parse(cuerpo), http);
  });
}
