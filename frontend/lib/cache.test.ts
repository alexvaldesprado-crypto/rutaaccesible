import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { guardarUltimo, leerUltimo, type Guardado } from "./cache";

const G: Guardado = {
  consulta: { lat: -33.418, lng: -70.607, radio: 500 },
  respuesta: { estacionamientos: [], total: 0, radio_m: 500 },
  guardadoEn: "2026-12-19T12:00:00.000Z",
};

describe("caché del último resultado", () => {
  it("guarda y lee el último resultado (el nuevo reemplaza al anterior)", async () => {
    const idb = new IDBFactory();
    expect(await leerUltimo(idb)).toBeNull();
    await guardarUltimo(G, idb);
    await guardarUltimo({ ...G, guardadoEn: "2026-12-19T13:00:00.000Z" }, idb);
    expect((await leerUltimo(idb))?.guardadoEn).toBe("2026-12-19T13:00:00.000Z");
  });

  it("sin IndexedDB no falla", async () => {
    await expect(guardarUltimo(G, undefined)).resolves.toBeUndefined();
    expect(await leerUltimo(undefined)).toBeNull();
  });
});
