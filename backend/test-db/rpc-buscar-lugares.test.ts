// RPC buscar_lugares contra Supabase local (npm run test:db -w backend). Datos sintéticos;
// cada test corre en una transacción que se revierte.
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

const url = process.env["DATABASE_URL_TEST"];
const sql = url ? postgres(url, { max: 1, onnotice: () => undefined }) : null;
const db = () => {
  if (!sql) throw new Error("sin base");
  return sql;
};
afterAll(async () => void (await sql?.end()));

class Revertir extends Error {}
async function enTransaccion(cuerpo: (tx: postgres.TransactionSql) => Promise<void>) {
  await db()
    .begin(async (tx) => {
      await cuerpo(tx);
      throw new Revertir();
    })
    .catch((e: unknown) => {
      if (!(e instanceof Revertir)) throw e;
    });
}

// Punto de búsqueda sintético en Ñuñoa; los lugares quedan a ~110, ~220 y ~5.500 m.
const P = { lat: -33.456, lng: -70.598 };
async function sembrar(tx: postgres.TransactionSql) {
  await tx`delete from public.lugares`;
  const filas = [
    ["node/1", "parque", "Parque Cerca", -33.457, -70.598],
    ["node/2", "parque", "Parque Medio", -33.458, -70.598],
    ["node/3", "restaurante", "Restaurante", -33.457, -70.598],
    ["node/4", "parque", "Parque Lejos", -33.406, -70.598],
  ] as const;
  for (const [osm, tipo, nombre, lat, lng] of filas) {
    await tx`insert into public.lugares (osm_id, tipo, nombre, comuna, ubicacion)
      values (${osm}, ${tipo}, ${nombre}, 'nunoa', ${`SRID=4326;POINT(${lng} ${lat})`})`;
  }
}

describe.skipIf(!sql)("buscar_lugares", () => {
  it("filtra por tipo y radio, y ordena por distancia", async () => {
    await enTransaccion(async (tx) => {
      await sembrar(tx);
      const filas =
        await tx`select nombre, lugar_tipo, distancia_m from public.buscar_lugares(${P.lat}, ${P.lng}, 1000, 'parque')`;
      expect(filas.map((f) => f["nombre"])).toEqual(["Parque Cerca", "Parque Medio"]);
      expect(filas[0]?.["distancia_m"]).toBeGreaterThan(100);
      expect(filas[0]?.["distancia_m"]).toBeLessThan(120);
    });
  });

  it("sin tipo trae todos los lugares del radio", async () => {
    await enTransaccion(async (tx) => {
      await sembrar(tx);
      const filas = await tx`select nombre from public.buscar_lugares(${P.lat}, ${P.lng}, 1000)`;
      expect(filas).toHaveLength(3);
    });
  });

  it("valida radio, k y tipo", async () => {
    for (const q of [
      db()`select * from public.buscar_lugares(${P.lat}, ${P.lng}, 5000)`,
      db()`select * from public.buscar_lugares(${P.lat}, ${P.lng}, 1000, null, 99)`,
      db()`select * from public.buscar_lugares(${P.lat}, ${P.lng}, 1000, 'casino')`,
    ]) {
      await expect(q).rejects.toMatchObject({ code: "22023" });
    }
  });

  it("RLS de lectura pública en la tabla; la RPC solo para service_role", async () => {
    const [fila] = await db()`select
      (select relrowsecurity from pg_class where oid = 'public.lugares'::regclass) as rls,
      has_function_privilege('anon', 'public.buscar_lugares(double precision, double precision, integer, text, integer)', 'execute') as anon,
      has_function_privilege('service_role', 'public.buscar_lugares(double precision, double precision, integer, text, integer)', 'execute') as srv`;
    expect(fila).toEqual({ rls: true, anon: false, srv: true });
  });
});
