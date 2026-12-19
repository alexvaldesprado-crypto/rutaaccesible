import type { EstadoEstimado } from "./plazas";

/** Forma + color + texto: el estado nunca depende solo del color (WCAG 1.4.1). */
export const PRESENTACION: Record<
  EstadoEstimado,
  {
    etiqueta: string;
    simbolo: string;
    forma: "circulo" | "cuadrado" | "triangulo" | "rombo";
    clase: string;
  }
> = {
  libre: {
    etiqueta: "Libre probable",
    simbolo: "✓",
    forma: "circulo",
    clase: "bg-exito text-white",
  },
  ocupado: {
    etiqueta: "Ocupado reportado",
    simbolo: "✕",
    forma: "cuadrado",
    clase: "bg-error text-white",
  },
  mal_uso: {
    etiqueta: "Mal uso reportado",
    simbolo: "!",
    forma: "triangulo",
    clase: "bg-alerta text-white",
  },
  inexistente: {
    etiqueta: "Posiblemente no existe",
    simbolo: "–",
    forma: "cuadrado",
    clase: "bg-texto-suave text-white",
  },
  sin_datos: {
    etiqueta: "Sin datos recientes",
    simbolo: "?",
    forma: "rombo",
    clase: "bg-sin-datos text-white",
  },
};

const km = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 1 });

export function distancia(m: number): string {
  return m < 1_000 ? `a ${Math.round(m / 10) * 10} m` : `a ${km.format(m / 1_000)} km`;
}

/** "hace 5 min", "hace 2 h", "hace 3 días". */
export function haceCuanto(iso: string, ahora = Date.now()): string {
  const min = Math.max(0, Math.round((ahora - Date.parse(iso)) / 60_000));
  if (min < 1) return "hace menos de 1 min";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return `hace ${d} ${d === 1 ? "día" : "días"}`;
}

const fecha = new Intl.DateTimeFormat("es-CL", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Santiago",
});

export function fechaHora(iso: string): string {
  return fecha.format(new Date(iso));
}
