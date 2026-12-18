// Entrada para Node (desarrollo local y, desde la fase 3, el Dockerfile).
import { serve } from "@hono/node-server";
import { crearApp } from "./crear-app.js";

const puerto = Number(process.env["PORT"] ?? 8787);

serve({ fetch: crearApp().fetch, port: puerto }, (info) => {
  console.log(JSON.stringify({ evento: "servidor_iniciado", puerto: info.port }));
});
