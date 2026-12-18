// Entrada para Vercel Functions (Hono zero-config): exporta la app por defecto.
// Vercel exige que este archivo importe "hono" y busca app.ts, index.ts y server.ts
// (en la raíz y en src/) en ese orden: no crear archivos con esos nombres que no exporten la app.
import type { Hono } from "hono";
import { crearApp } from "./crear-app.js";

const app: Hono = crearApp();

export default app;
