import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { z } from "zod";
import { leerEnv } from "../config/env.js";

export interface Usuario {
  id: string;
  anonimo: boolean;
}

/** Devuelve el usuario del token o null si es inválido, vencido o de otro emisor. */
export type VerificarToken = (token: string) => Promise<Usuario | null>;

const claims = z.object({
  sub: z.guid(),
  role: z.literal("authenticated"),
  is_anonymous: z.boolean().optional(),
});

/** Verifica un JWT de Supabase Auth contra un conjunto de claves (JWKS) y el emisor del proyecto. */
export function verificadorJwt(claves: JWTVerifyGetKey, emisor: string): VerificarToken {
  return async (token) => {
    try {
      const { payload } = await jwtVerify(token, claves, {
        issuer: emisor,
        audience: "authenticated",
        algorithms: ["ES256", "RS256"],
      });
      const c = claims.safeParse(payload);
      return c.success ? { id: c.data.sub, anonimo: c.data.is_anonymous ?? false } : null;
    } catch {
      return null;
    }
  };
}

/**
 * Verificador del proyecto: claves públicas desde el JWKS de Supabase (firma asimétrica ES256).
 * jose las cachea y las recarga si aparece un `kid` nuevo; no se necesita SUPABASE_JWT_SECRET.
 */
export function verificadorSupabase(leer = leerEnv): VerificarToken {
  const url = leer("SUPABASE_URL")?.replace(/\/$/, "");
  if (!url) return async () => null;
  const jwks = createRemoteJWKSet(new URL(`${url}/auth/v1/.well-known/jwks.json`), {
    timeoutDuration: 5_000,
    cooldownDuration: 30_000,
    cacheMaxAge: 10 * 60_000,
  });
  return verificadorJwt(jwks, `${url}/auth/v1`);
}

/** Extrae el token de "Authorization: Bearer <token>". */
export function tokenBearer(cabecera: string | undefined): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(cabecera ?? "");
  return m?.[1] ?? null;
}
