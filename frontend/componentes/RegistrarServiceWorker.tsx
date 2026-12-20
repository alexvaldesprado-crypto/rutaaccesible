"use client";

import { useEffect } from "react";

/** Registra el Service Worker (public/sw.js), solo en producción para no interferir con el desarrollo. */
export function RegistrarServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Sin Service Worker la app sigue funcionando en línea; no se informa al usuario.
    });
  }, []);
  return null;
}
