// Tests de las RPC contra Supabase local. Se ejecutan con `npm run test:db -w backend`
// (toma la URL de `supabase status`); sin DATABASE_URL_TEST se omiten (el CI los suma en F3).
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

const url = process.env["DATABASE_URL_TEST"];
const sql = url ? postgres(url, { max: 1, onnotice: () => undefined }) : null;

class Revertir extends Error {}

/** Ejecuta el cuerpo en una transacción y la revierte siempre: los tests no dejan datos. */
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

// Datos sintéticos alrededor del Costanera Center (Providencia).
const CENTRO = { lat: -33.4175, lng: -70.6065 };
const USUARIO = "00000000-0000-0000-0000-00000000f101";
const USUARIO_2 = "00000000-0000-0000-0000-00000000f102";

async function sembrar(tx: postgres.TransactionSql) {
  await tx`insert into auth.users (id, instance_id, aud, role, email) values
    (${USUARIO}, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-f1@ejemplo.test'),
    (${USUARIO_2}, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-f2@ejemplo.test')`;
  const plazas = [
    { nombre: "a_100m", lat: -33.4184, lng: -70.6065, comuna: "providencia" },
    { nombre: "b_400m", lat: -33.4211, lng: -70.6065, comuna: "providencia" },
    { nombre: "c_800m_lc", lat: -33.4175, lng: -70.598, comuna: "las_condes" },
    { nombre: "d_5km", lat: -33.4375, lng: -70.65, comuna: "santiago" },
  ];
  const ids: Record<string, string> = {};
  for (const p of plazas) {
    const [fila] = await tx`
      insert into public.estacionamientos (comuna, ubicacion, direccion, fuente)
      values (${p.comuna}::public.comuna,
              extensions.st_setsrid(extensions.st_makepoint(${p.lng}, ${p.lat}), 4326)::extensions.geography,
              ${"Calle sintética " + p.nombre}, 'propio')
      returning id`;
    ids[p.nombre] = (fila as { id: string }).id;
  }
  return ids as Record<"a_100m" | "b_400m" | "c_800m_lc" | "d_5km", string>;
}

async function reportar(
  tx: postgres.TransactionSql,
  plaza: string,
  estado: string,
  haceMin: number,
  usuario = USUARIO,
) {
  await tx`
    insert into public.reportes (estacionamiento_id, usuario_id, estado, creado_en, expira_en, idempotency_key)
    values (${plaza}, ${usuario}, ${estado}::public.estado_reporte,
            now() - make_interval(mins => ${haceMin}),
            now() - make_interval(mins => ${haceMin}) + interval '45 minutes',
            ${crypto.randomUUID()})`;
}

type Fila = {
  id: string;
  distancia_m: number;
  estado_estimado: string;
  ultimo_reporte: Date | null;
};

const buscar = (tx: postgres.TransactionSql, radio = 1000, comuna: string | null = null) =>
  tx<
    Fila[]
  >`select * from public.buscar_estacionamientos(${CENTRO.lat}, ${CENTRO.lng}, ${radio}, ${comuna}::public.comuna)`;

afterAll(async () => {
  await sql?.end();
});

describe.skipIf(!sql)("RPC buscar_estacionamientos", () => {
  it("devuelve las plazas dentro del radio ordenadas por distancia", async () => {
    await enTransaccion(async (tx) => {
      const ids = await sembrar(tx);
      const filas = await buscar(tx, 1000);
      const nuestras = filas.filter((f) => Object.values(ids).includes(f.id));
      expect(nuestras.map((f) => f.id)).toEqual([ids.a_100m, ids.b_400m, ids.c_800m_lc]);
      expect(nuestras[0]?.distancia_m).toBeGreaterThan(90);
      expect(nuestras[0]?.distancia_m).toBeLessThan(110);
    });
  });

  it("filtra por comuna", async () => {
    await enTransaccion(async (tx) => {
      const ids = await sembrar(tx);
      const filas = await buscar(tx, 1000, "las_condes");
      expect(filas.map((f) => f.id)).toContain(ids.c_800m_lc);
      expect(filas.map((f) => f.id)).not.toContain(ids.a_100m);
    });
  });

  it.each([
    ["radio 3001", 3001, CENTRO.lat, /radio_m/],
    ["radio 0", 0, CENTRO.lat, /radio_m/],
    ["latitud -95", 100, -95, /coordenadas/],
  ] as const)("rechaza %s", async (_caso, radio, lat, error) => {
    // Cada error aborta la transacción: un caso por transacción.
    await enTransaccion(async (tx) => {
      await expect(
        tx`select * from public.buscar_estacionamientos(${lat}, ${CENTRO.lng}, ${radio})`,
      ).rejects.toThrow(error);
    });
  });
});

describe.skipIf(!sql)("estado estimado", () => {
  const estadoDe = async (tx: postgres.TransactionSql, id: string) =>
    (await buscar(tx)).find((f) => f.id === id);

  it("sin reportes vigentes es sin_datos", async () => {
    await enTransaccion(async (tx) => {
      const ids = await sembrar(tx);
      await reportar(tx, ids.a_100m, "libre", 60); // expirado (45 min)
      const f = await estadoDe(tx, ids.a_100m);
      expect(f?.estado_estimado).toBe("sin_datos");
      expect(f?.ultimo_reporte).toBeNull();
    });
  });

  it("toma el reporte vigente más reciente", async () => {
    await enTransaccion(async (tx) => {
      const ids = await sembrar(tx);
      await reportar(tx, ids.a_100m, "libre", 30);
      await reportar(tx, ids.a_100m, "ocupado", 5);
      const f = await estadoDe(tx, ids.a_100m);
      expect(f?.estado_estimado).toBe("ocupado");
      expect(f?.ultimo_reporte).not.toBeNull();
    });
  });

  it("un solo 'inexistente' no basta: usa el último estado válido", async () => {
    await enTransaccion(async (tx) => {
      const ids = await sembrar(tx);
      await reportar(tx, ids.a_100m, "mal_uso", 20);
      await reportar(tx, ids.a_100m, "inexistente", 2);
      expect((await estadoDe(tx, ids.a_100m))?.estado_estimado).toBe("mal_uso");
      await reportar(tx, ids.b_400m, "inexistente", 2);
      expect((await estadoDe(tx, ids.b_400m))?.estado_estimado).toBe("sin_datos");
    });
  });

  it("dos 'inexistente' vigentes marcan la plaza como inexistente", async () => {
    await enTransaccion(async (tx) => {
      const ids = await sembrar(tx);
      await reportar(tx, ids.a_100m, "libre", 1);
      await reportar(tx, ids.a_100m, "inexistente", 10, USUARIO);
      await reportar(tx, ids.a_100m, "inexistente", 3, USUARIO_2);
      expect((await estadoDe(tx, ids.a_100m))?.estado_estimado).toBe("inexistente");
    });
  });
});

describe.skipIf(!sql)("RPC detalle_estacionamiento", () => {
  it("resume reportes vigentes sin exponer usuarios", async () => {
    await enTransaccion(async (tx) => {
      const ids = await sembrar(tx);
      await reportar(tx, ids.a_100m, "libre", 10);
      await reportar(tx, ids.a_100m, "ocupado", 4);
      await reportar(tx, ids.a_100m, "ocupado", 2, USUARIO_2);
      await reportar(tx, ids.a_100m, "libre", 90); // expirado: solo en ultimos_reportes
      const [fila] = await tx`select public.detalle_estacionamiento(${ids.a_100m}) as d`;
      const d = (fila as { d: Record<string, unknown> }).d;
      expect(d["estado_estimado"]).toBe("ocupado");
      expect(d["reportes_vigentes"]).toEqual({ libre: 1, ocupado: 2 });
      expect(d["ultimos_reportes"]).toHaveLength(4);
      const texto = JSON.stringify(d);
      expect(texto).not.toContain(USUARIO);
      expect(texto).not.toContain("usuario_id");
      expect(texto).not.toContain("idempotency_key");
    });
  });

  it("devuelve null si la plaza no existe", async () => {
    await enTransaccion(async (tx) => {
      const [fila] = await tx`select public.detalle_estacionamiento(${crypto.randomUUID()}) as d`;
      expect((fila as { d: unknown }).d).toBeNull();
    });
  });
});

describe.skipIf(!sql)("permisos", () => {
  it.each(["anon", "authenticated"])("%s no puede ejecutar las RPC", async (rol) => {
    await enTransaccion(async (tx) => {
      await tx.unsafe(`set local role ${rol}`);
      await expect(
        tx`select * from public.buscar_estacionamientos(${CENTRO.lat}, ${CENTRO.lng}, ${500})`,
      ).rejects.toThrow(/permission denied/);
    });
  });

  it("service_role sí puede", async () => {
    await enTransaccion(async (tx) => {
      await tx.unsafe("set local role service_role");
      await expect(buscar(tx, 500)).resolves.toBeDefined();
    });
  });
});
