import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWK } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { tokenBearer, verificadorJwt, type VerificarToken } from "./jwt.js";

const EMISOR = "https://proyecto.ejemplo.test/auth/v1";
const SUB = "5b1d2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";

let privada: CryptoKey;
let otraPrivada: CryptoKey;
let verificar: VerificarToken;

beforeAll(async () => {
  const par = await generateKeyPair("ES256");
  privada = par.privateKey;
  otraPrivada = (await generateKeyPair("ES256")).privateKey;
  const jwk: JWK = { ...(await exportJWK(par.publicKey)), kid: "k1", alg: "ES256", use: "sig" };
  verificar = verificadorJwt(createLocalJWKSet({ keys: [jwk] }), EMISOR);
});

function token(
  claims: Record<string, unknown> = {},
  opciones: { clave?: CryptoKey; exp?: string; iss?: string; aud?: string } = {},
) {
  return new SignJWT({ role: "authenticated", is_anonymous: true, ...claims })
    .setProtectedHeader({ alg: "ES256", kid: "k1" })
    .setSubject(SUB)
    .setIssuer(opciones.iss ?? EMISOR)
    .setAudience(opciones.aud ?? "authenticated")
    .setIssuedAt()
    .setExpirationTime(opciones.exp ?? "1h")
    .sign(opciones.clave ?? privada);
}

describe("verificadorJwt", () => {
  it("acepta un token válido de usuario anónimo", async () => {
    expect(await verificar(await token())).toEqual({ id: SUB, anonimo: true });
  });

  it("rechaza firma de otra clave, vencido, otro emisor, otra audiencia o rol anon", async () => {
    const casos = [
      await token({}, { clave: otraPrivada }),
      await token({}, { exp: "-1m" }),
      await token({}, { iss: "https://otro.ejemplo.test/auth/v1" }),
      await token({}, { aud: "anon" }),
      await token({ role: "anon" }),
      "no.es.jwt",
    ];
    for (const [i, t] of casos.entries()) expect(await verificar(t), `caso ${i}`).toBeNull();
  });
});

describe("tokenBearer", () => {
  it("extrae el token de la cabecera", () => {
    expect(tokenBearer("Bearer abc.def.ghi")).toBe("abc.def.ghi");
    expect(tokenBearer("bearer x")).toBe("x");
    expect(tokenBearer("Basic x")).toBeNull();
    expect(tokenBearer(undefined)).toBeNull();
  });
});
