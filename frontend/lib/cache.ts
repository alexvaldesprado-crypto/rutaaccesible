import { z } from "zod";
import { COMUNAS, RADIOS } from "./alcance";
import { respuestaBusqueda, type Consulta, type RespuestaBusqueda } from "./plazas";

/** Último resultado del mapa, para mostrarlo sin red (plan.md fase 1). */
export interface Guardado {
  consulta: Consulta;
  respuesta: RespuestaBusqueda;
  guardadoEn: string;
}

const esquema = z.object({
  consulta: z.object({
    lat: z.number(),
    lng: z.number(),
    radio: z.union(RADIOS.map((r) => z.literal(r))),
    comuna: z.enum(COMUNAS).optional(),
  }),
  respuesta: respuestaBusqueda,
  guardadoEn: z.string(),
});

const BASE = "rutaaccesible";
const ALMACEN = "mapa";
const CLAVE = "ultimo";

function abrir(idb: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const pet = idb.open(BASE, 1);
    pet.onupgradeneeded = () => pet.result.createObjectStore(ALMACEN);
    pet.onsuccess = () => resolve(pet.result);
    pet.onerror = () => reject(pet.error ?? new Error("indexeddb"));
  });
}

function operar<T>(
  idb: IDBFactory,
  modo: IDBTransactionMode,
  accion: (a: IDBObjectStore) => IDBRequest,
): Promise<T | undefined> {
  return abrir(idb).then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(ALMACEN, modo);
        const pet = accion(tx.objectStore(ALMACEN));
        tx.oncomplete = () => {
          db.close();
          resolve(pet.result as T | undefined);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error ?? new Error("indexeddb"));
        };
      }),
  );
}

function fabrica(): IDBFactory | undefined {
  return typeof indexedDB === "undefined" ? undefined : indexedDB;
}

/** Guarda la ubicación ya redondeada; nunca falla hacia la UI. */
export async function guardarUltimo(g: Guardado, idb = fabrica()): Promise<void> {
  if (!idb) return;
  try {
    await operar(idb, "readwrite", (a) => a.put(g, CLAVE));
  } catch {
    // Sin IndexedDB (modo privado, cuota): la app sigue funcionando sin catálogo guardado.
  }
}

export async function leerUltimo(idb = fabrica()): Promise<Guardado | null> {
  if (!idb) return null;
  try {
    const crudo = await operar<unknown>(idb, "readonly", (a) => a.get(CLAVE));
    const g = esquema.safeParse(crudo);
    return g.success ? g.data : null;
  } catch {
    return null;
  }
}
