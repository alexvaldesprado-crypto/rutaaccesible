// Entrada para Vercel Functions (Hono zero-config): exporta la app por defecto.
// Ojo: Vercel busca app.ts, index.ts y server.ts (en raíz y src/) en ese orden; no crear
// archivos con esos nombres que no exporten la app.
import { crearApp } from "./crear-app.js";

export default crearApp();
