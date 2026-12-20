// Búsqueda híbrida del RAG contra Supabase local (npm run test:db -w backend).
// Vectores sintéticos de 1.024 dimensiones; cada test corre en una transacción que se revierte.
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
  if (!sql) throw new Error("sin base");
  await sql
    .begin(async (tx) => {
      await cuerpo(tx);
      throw new Revertir();
    })
    .catch((e: unknown) => {
      if (!(e instanceof Revertir)) throw e;
    });
}

/** Vector unitario en el eje `eje` (más un poco de ruido en `mezcla`). */
function eje(i: number, mezcla?: { eje: number; peso: number }): string {
  const v = Array.from({ length: 1_024 }, () => 0);
  v[i] = 1;
  if (mezcla) v[mezcla.eje] = mezcla.peso;
  return `[${v.join(",")}]`;
}

async function sembrar(tx: postgres.TransactionSql) {
  // Índice vacío solo dentro de la transacción (se revierte): la base local puede tener las fichas reales.
  await tx`delete from public.documentos_rag`;
  const [doc] = await tx<{ id: string }[]>`
    insert into public.documentos_rag (slug, titulo, fuente_url, fecha_fuente)
    values ('prueba-rag', 'Ficha de prueba', 'https://ejemplo.test', '2026-01-01') returning id`;
  const frags = [
    {
      seccion: "multas",
      contenido: "La multa por usar un estacionamiento reservado es grave.",
      v: eje(0),
    },
    {
      seccion: "credencial",
      contenido: "La credencial se tramita en el Registro Civil.",
      v: eje(1),
    },
    { seccion: "metro", contenido: "Los ascensores del Metro pueden fallar.", v: eje(2) },
  ];
  for (const f of frags) {
    await tx`insert into public.fragmentos_rag (documento_id, seccion, contenido, embedding)
      values (${doc?.id ?? ""}, ${f.seccion}, ${f.contenido}, ${f.v}::extensions.vector)`;
  }
}

describe.skipIf(!sql)("buscar_fragmentos (RRF coseno + texto)", () => {
  it("devuelve primero el fragmento cercano en embedding y en texto, con su documento", async () => {
    await enTransaccion(async (tx) => {
      await sembrar(tx);
      const filas = await tx`select * from public.buscar_fragmentos(
        ${eje(0, { eje: 1, peso: 0.2 })}::extensions.vector, 'multa estacionamiento reservado', 3)`;
      expect(filas[0]).toMatchObject({
        slug: "prueba-rag",
        titulo: "Ficha de prueba",
        fuente_url: "https://ejemplo.test",
        seccion: "multas",
        rango_semantico: 1,
        rango_lexico: 1,
      });
      expect(filas.map((f) => f["seccion"])).toEqual(["multas", "credencial", "metro"]);
    });
  });

  it("el texto puede subir un fragmento que el embedding deja atrás (fusión RRF)", async () => {
    await enTransaccion(async (tx) => {
      await sembrar(tx);
      // El embedding apunta a «metro», pero el texto solo coincide con «credencial».
      const filas = await tx`select seccion, rango_semantico, rango_lexico, puntaje
        from public.buscar_fragmentos(${eje(2, { eje: 1, peso: 0.9 })}::extensions.vector,
          'credencial Registro Civil', 2)`;
      expect(filas.map((f) => f["seccion"])).toEqual(["credencial", "metro"]);
      expect(filas[0]?.["rango_lexico"]).toBe(1);
      expect(filas[1]?.["rango_lexico"]).toBeNull();
    });
  });

  it("en lo léxico basta con algunas palabras: una pregunta completa también coincide", async () => {
    await enTransaccion(async (tx) => {
      await sembrar(tx);
      const filas = await tx`select seccion, rango_lexico from public.buscar_fragmentos(
        ${eje(5)}::extensions.vector, '¿Cuánto me cobran de multa si me estaciono ahí?', 3)`;
      expect(filas.find((f) => f["seccion"] === "multas")?.["rango_lexico"]).toBe(1);
      const vacias = await tx`select count(*)::int as n from public.buscar_fragmentos(
        ${eje(0)}::extensions.vector, 'de la el', 3) where rango_lexico is not null`;
      expect(vacias[0]?.["n"]).toBe(0); // solo palabras vacías: sin parte léxica, sin error
    });
  });

  it("sin embedding (Voyage caído) busca solo por texto, sin colar fragmentos al azar", async () => {
    await enTransaccion(async (tx) => {
      await sembrar(tx);
      const filas = await tx`select seccion, rango_semantico, rango_lexico
        from public.buscar_fragmentos(null, 'credencial Registro Civil', 5)`;
      expect(filas).toEqual([{ seccion: "credencial", rango_semantico: null, rango_lexico: 1 }]);
    });
  });

  it("acepta texto con sintaxis rara y limita k entre 1 y 20", async () => {
    await enTransaccion(async (tx) => {
      await sembrar(tx);
      const raras = await tx`select count(*)::int as n from public.buscar_fragmentos(
        ${eje(0)}::extensions.vector, ${'"(&|!) or -'}, 5)`;
      expect(raras[0]?.["n"]).toBe(3);
    });
    await expect(
      db()`select * from public.buscar_fragmentos(${eje(0)}::extensions.vector, 'x', 50)`,
    ).rejects.toMatchObject({ code: "22023" });
  });

  it("solo la service_role puede ejecutarla", async () => {
    const [fila] = await db()`select
      has_function_privilege('anon', 'public.buscar_fragmentos(extensions.vector, text, integer)', 'execute') as anon,
      has_function_privilege('authenticated', 'public.buscar_fragmentos(extensions.vector, text, integer)', 'execute') as auth,
      has_function_privilege('service_role', 'public.buscar_fragmentos(extensions.vector, text, integer)', 'execute') as srv`;
    expect(fila).toEqual({ anon: false, auth: false, srv: true });
  });
});
