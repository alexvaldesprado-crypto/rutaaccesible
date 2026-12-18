// Service Worker mínimo de RutaAccesible (fase 0): hace la PWA instalable y muestra la
// página de inicio guardada si no hay red. Nunca cachea /api/*.
// El Service Worker completo (shell, estilos, último mapa) llega en la fase 3.
const CACHE = "rutaaccesible-v1";
const SHELL = ["/", "/manifest.webmanifest", "/iconos/icono-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match("/").then((r) => r ?? new Response("Sin conexión", { status: 503 })),
      ),
    );
  }
});
