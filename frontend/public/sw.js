// Service Worker de RutaAccesible (fase 3).
// - Páginas: red primero; sin red, la última versión guardada de esa página o la portada.
// - /_next/static (archivos con hash, inmutables): caché primero.
// - Íconos, imágenes, worker del mapa y manifest: caché y actualización en segundo plano.
// - Nunca toca /api/* (la última búsqueda de estacionamientos vive en IndexedDB, lib/cache.ts)
//   ni otros orígenes (teselas del mapa base): no guarda datos de la persona.
const VERSION = "v2";
const PAGINAS = `rutaaccesible-paginas-${VERSION}`;
const ESTATICOS = `rutaaccesible-estaticos-${VERSION}`;
const VIGENTES = [PAGINAS, ESTATICOS];

const SHELL = ["/", "/guia", "/asistente"];
const RECURSOS = [
  "/manifest.webmanifest",
  "/icon.svg",
  "/iconos/icono-192.png",
  "/iconos/icono-512.png",
  "/imagenes/silla-ruedas.webp",
  "/imagenes/mapa-vacio.webp",
  "/imagenes/asistente-voz.webp",
];
const SIN_RED = `<!doctype html><html lang="es-CL"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sin conexión · RutaAccesible</title><main style="font-family:system-ui,sans-serif;padding:1.5rem;color:#1a1f29"><h1>Sin conexión</h1><p>No pudimos cargar esta página. Revisa tu conexión e inténtalo de nuevo.</p><p><a href="/" style="color:#0b5cad">Volver al mapa</a></p></main></html>`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(PAGINAS).then((c) => c.addAll(SHELL)),
      caches.open(ESTATICOS).then((c) => c.addAll(RECURSOS)),
    ]).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((claves) =>
        Promise.all(
          claves
            .filter((c) => c.startsWith("rutaaccesible-") && !VIGENTES.includes(c))
            .map((c) => caches.delete(c)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

const guardable = (res) => res && res.ok && res.type === "basic";

async function redPrimero(request) {
  const cache = await caches.open(PAGINAS);
  try {
    const res = await fetch(request);
    if (guardable(res)) await cache.put(request, res.clone());
    return res;
  } catch {
    return (
      (await cache.match(request, { ignoreSearch: true })) ??
      (await cache.match("/")) ??
      new Response(SIN_RED, {
        status: 503,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      })
    );
  }
}

async function cachePrimero(request) {
  const cache = await caches.open(ESTATICOS);
  const guardado = await cache.match(request);
  if (guardado) return guardado;
  const res = await fetch(request);
  if (guardable(res)) await cache.put(request, res.clone());
  return res;
}

async function guardadoYActualizar(request, esperar) {
  const cache = await caches.open(ESTATICOS);
  const guardado = await cache.match(request);
  const red = fetch(request)
    .then(async (res) => {
      if (guardable(res)) await cache.put(request, res.clone());
      return res;
    })
    .catch(() => guardado);
  esperar(red);
  return guardado ?? red;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(redPrimero(request));
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cachePrimero(request));
  } else if (
    /^\/(iconos|imagenes|vendor)\//.test(url.pathname) ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/icon.svg"
  ) {
    event.respondWith(guardadoYActualizar(request, (p) => event.waitUntil(p)));
  }
});
