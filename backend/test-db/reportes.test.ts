// Repositorio de reportes contra la PostgREST de Supabase local (npm run test:db -w backend).
// Usa las plazas y usuarios sintéticos de supabase/seed.sql y borra lo que crea.
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { restSupabase } from "../src/datos/supabase.js";
import { repositorioReportesSupabase } from "../src/reportes/repositorio.js";

const url = process.env["SUPABASE_URL_TEST"];
const clave = process.env["SUPABASE_KEY_TEST"];
const db = process.env["DATABASE_URL_TEST"];
const listo = Boolean(url && clave && db);

const PLAZA = "11111111-0000-0000-0000-000000000007";
const U1 = "00000000-0000-0000-0000-00000000a001";
const U2 = "00000000-0000-0000-0000-00000000a002";
const claves: string[] = [];
const nuevaClave = () => {
  const k = `test-${randomUUID()}`;
  claves.push(k);
  return k;
};

const sql = listo ? postgres(db ?? "", { max: 1 }) : null;
afterAll(async () => {
  if (sql && claves.length)
    await sql`delete from public.reportes where idempotency_key in ${sql(claves)}`;
  await sql?.end();
});

describe.skipIf(!listo)("repositorioReportesSupabase (PostgREST local)", () => {
  const repo = repositorioReportesSupabase(
    restSupabase((n) => ({ SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: clave })[n]),
  );

  it("crea, y el reintento con la misma clave devuelve el mismo reporte", async () => {
    const datos = {
      estacionamiento_id: PLAZA,
      estado: "libre" as const,
      idempotency_key: nuevaClave(),
    };
    const a = await repo.crear(U1, datos);
    expect(a.tipo).toBe("creado");
    const b = await repo.crear(U1, datos);
    expect(b).toEqual({ tipo: "repetido", reporte: a.tipo === "creado" ? a.reporte : null });
    const [fila] = await (sql ??
      postgres())`select count(*)::int n from public.reportes where idempotency_key = ${datos.idempotency_key}`;
    expect((fila as { n: number }).n).toBe(1);
  });

  it("la misma clave con otro usuario u otro estado es conflicto", async () => {
    const datos = {
      estacionamiento_id: PLAZA,
      estado: "ocupado" as const,
      idempotency_key: nuevaClave(),
    };
    expect((await repo.crear(U1, datos)).tipo).toBe("creado");
    expect((await repo.crear(U2, datos)).tipo).toBe("conflicto");
    expect((await repo.crear(U1, { ...datos, estado: "libre" })).tipo).toBe("conflicto");
  });

  it("plaza inexistente", async () => {
    const r = await repo.crear(U1, {
      estacionamiento_id: randomUUID(),
      estado: "libre",
      idempotency_key: nuevaClave(),
    });
    expect(r.tipo).toBe("plaza_inexistente");
  });

  it("expira_en queda 45 min después de creado_en", async () => {
    const r = await repo.crear(U1, {
      estacionamiento_id: PLAZA,
      estado: "mal_uso",
      idempotency_key: nuevaClave(),
    });
    if (r.tipo !== "creado") throw new Error(r.tipo);
    const minutos = (Date.parse(r.reporte.expira_en) - Date.parse(r.reporte.creado_en)) / 60_000;
    expect(minutos).toBeCloseTo(45, 0);
  });
});
