// Prueba el Service Worker real (public/sw.js) en una sandbox con caches y fetch falsos.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

const CODIGO = readFileSync(join(process.cwd(), "public", "sw.js"), "utf8");
const ORIGEN = "https://rutaaccesible-web.vercel.app";

type Escucha = (e: unknown) => void;

function montar(red: (url: string) => Promise<Response>) {
  const almacenes = new Map<string, Map<string, Response>>();
  const clave = (r: Request | string) => {
    const u = new URL(typeof r === "string" ? r : r.url, ORIGEN);
    return u.pathname;
  };
  const caches = {
    open: async (nombre: string) => {
      const m = almacenes.get(nombre) ?? new Map<string, Response>();
      almacenes.set(nombre, m);
      return {
        match: async (r: Request | string) => m.get(clave(r))?.clone(),
        put: async (r: Request | string, res: Response) => void m.set(clave(r), res),
        addAll: async (urls: string[]) => {
          for (const u of urls) m.set(clave(u), new Response(`guardado ${u}`));
        },
      };
    },
    keys: async () => [...almacenes.keys()],
    delete: async (n: string) => almacenes.delete(n),
  };
  const escuchas: Record<string, Escucha> = {};
  const self = {
    location: { origin: ORIGEN },
    addEventListener: (t: string, f: Escucha) => (escuchas[t] = f),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
  };
  const fetch = vi.fn(async (r: Request | string) => {
    const res = await red(typeof r === "string" ? r : r.url);
    Object.defineProperty(res, "type", { value: "basic" });
    return res;
  });
  runInNewContext(CODIGO, { self, caches, fetch, Response, URL, Promise });

  async function pedir(ruta: string, mode: RequestMode = "same-origin", method = "GET") {
    let respuesta: Promise<Response> | undefined;
    const esperas: Promise<unknown>[] = [];
    const request = { url: ruta.startsWith("https://") ? ruta : `${ORIGEN}${ruta}`, method, mode };
    escuchas["fetch"]?.({
      request,
      respondWith: (p: Promise<Response>) => (respuesta = p),
      waitUntil: (p: Promise<unknown>) => esperas.push(p),
    });
    const r = respuesta ? await respuesta : undefined;
    await Promise.all(esperas);
    return r;
  }
  async function instalar() {
    let p: Promise<unknown> | undefined;
    escuchas["install"]?.({ waitUntil: (x: Promise<unknown>) => (p = x) });
    await p;
  }
  return { pedir, instalar, fetch, almacenes };
}

describe("Service Worker", () => {
  it("instala el shell: portada, guía, asistente, íconos e imágenes", async () => {
    const sw = montar(async () => new Response("ok"));
    await sw.instalar();
    const paginas = [...(sw.almacenes.get("rutaaccesible-paginas-v2")?.keys() ?? [])];
    expect(paginas).toEqual(["/", "/guia", "/asistente"]);
    expect(sw.almacenes.get("rutaaccesible-estaticos-v2")?.has("/imagenes/mapa-vacio.webp")).toBe(
      true,
    );
  });

  it("páginas: red primero y, sin red, la versión guardada", async () => {
    let enLinea = true;
    const sw = montar(async (u) => {
      if (!enLinea) throw new TypeError("sin red");
      return new Response(`fresca ${new URL(u).pathname}`);
    });
    await sw.instalar();
    expect(await (await sw.pedir("/guia", "navigate"))?.text()).toBe("fresca /guia");
    enLinea = false;
    expect(await (await sw.pedir("/guia", "navigate"))?.text()).toBe("fresca /guia");
    // Una página nunca visitada cae a la portada guardada.
    expect(await (await sw.pedir("/estacionamiento/abc", "navigate"))?.text()).toBe("guardado /");
  });

  it("sin red y sin nada guardado: página de error propia, en español", async () => {
    const sw = montar(async () => {
      throw new TypeError("sin red");
    });
    const r = await sw.pedir("/guia", "navigate");
    expect(r?.status).toBe(503);
    expect(await r?.text()).toContain("Sin conexión");
  });

  it("estáticos de Next: caché primero (una sola descarga)", async () => {
    const sw = montar(async () => new Response("js"));
    await sw.pedir("/_next/static/chunks/app.js");
    await sw.pedir("/_next/static/chunks/app.js");
    expect(sw.fetch).toHaveBeenCalledTimes(1);
  });

  it("nunca intercepta la API, otros orígenes ni peticiones POST", async () => {
    const sw = montar(async () => new Response("x"));
    expect(await sw.pedir("/api/estacionamientos?lat=-33.4&lng=-70.6")).toBeUndefined();
    expect(await sw.pedir("/api/chat", "same-origin", "POST")).toBeUndefined();
    // Teselas del mapa base: otro origen.
    expect(await sw.pedir("https://tiles.openfreemap.org/planet/1/0/0.pbf")).toBeUndefined();
    expect(sw.fetch).not.toHaveBeenCalled();
  });
});
