import { z } from "zod";
import { redondear } from "./alcance";

/** Eventos SSE de POST /api/chat (spec.md §6). Lo que no calce con el esquema se ignora. */
const cita = z.object({ slug: z.string(), titulo: z.string(), fuente_url: z.url() });
export type Cita = z.infer<typeof cita>;

export const eventoChat = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("token"), texto: z.string() }),
  z.object({
    tipo: z.literal("tool"),
    nombre: z.string(),
    parametros_resumen: z.record(z.string(), z.unknown()),
  }),
  z.object({
    tipo: z.literal("confirmacion"),
    token: z.string(),
    estacionamiento_id: z.string(),
    direccion: z.string().nullable(),
    estado: z.string(),
  }),
  z.object({
    tipo: z.literal("evaluacion"),
    aprobado: z.boolean().nullable(),
    puntaje: z.number().nullable(),
    problemas: z.array(z.string()),
  }),
  z.object({ tipo: z.literal("reemplazo"), texto: z.string(), motivo: z.string() }),
  z.object({
    tipo: z.literal("fin"),
    intencion: z.string().nullable(),
    iteraciones: z.number(),
    citas: z.array(cita).default([]),
  }),
  z.object({ tipo: z.literal("error"), codigo: z.string(), mensaje: z.string() }),
]);
export type EventoChat = z.infer<typeof eventoChat>;

/**
 * Parser SSE incremental: recibe trozos de texto (pueden cortar un evento a la mitad) y entrega
 * los eventos completos. Formato del backend: "event: x\ndata: {json}\n\n".
 */
export function parserSse(alEvento: (e: EventoChat) => void) {
  let resto = "";
  return (trozo: string) => {
    resto += trozo.replace(/\r\n/g, "\n");
    let fin: number;
    while ((fin = resto.indexOf("\n\n")) >= 0) {
      const bloque = resto.slice(0, fin);
      resto = resto.slice(fin + 2);
      let tipo = "";
      const datos: string[] = [];
      for (const linea of bloque.split("\n")) {
        if (linea.startsWith("event:")) tipo = linea.slice(6).trim();
        else if (linea.startsWith("data:")) datos.push(linea.slice(5).replace(/^ /, ""));
      }
      if (!tipo || datos.length === 0) continue;
      try {
        const r = eventoChat.safeParse({ tipo, ...JSON.parse(datos.join("\n")) });
        if (r.success) alEvento(r.data);
      } catch {
        // Un evento corrupto no corta la conversación.
      }
    }
  };
}

export type FalloChat =
  "sin_red" | "demasiadas_solicitudes" | "no_autenticado" | "parametros_invalidos" | "servidor";

export interface PedidoChat {
  sesionId: string;
  mensaje: string;
  ubicacion?: { lat: number; lng: number } | undefined;
  token: string | null;
}

/** Envía un mensaje y entrega los eventos a medida que llegan. Nunca lanza. */
export async function enviarMensaje(
  p: PedidoChat,
  alEvento: (e: EventoChat) => void,
  opciones: { fetcher?: typeof fetch; signal?: AbortSignal } = {},
): Promise<{ ok: true } | { ok: false; fallo: FalloChat; reintentarEnS?: number }> {
  const fetcher = opciones.fetcher ?? fetch;
  let res: Response;
  try {
    res = await fetcher("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        ...(p.token ? { Authorization: `Bearer ${p.token}` } : {}),
      },
      body: JSON.stringify({
        sesion_id: p.sesionId,
        mensaje: p.mensaje,
        // Privacidad (regla 6): la ubicación sale del teléfono redondeada a ~100 m.
        ...(p.ubicacion
          ? { ubicacion: { lat: redondear(p.ubicacion.lat), lng: redondear(p.ubicacion.lng) } }
          : {}),
      }),
      ...(opciones.signal ? { signal: opciones.signal } : {}),
    });
  } catch {
    return { ok: false, fallo: "sin_red" };
  }
  if (!res.ok || !res.body) {
    const porEstado: Record<number, FalloChat> = {
      400: "parametros_invalidos",
      401: "no_autenticado",
      429: "demasiadas_solicitudes",
    };
    const espera = Number(res.headers.get("Retry-After"));
    return {
      ok: false,
      fallo: porEstado[res.status] ?? "servidor",
      ...(Number.isFinite(espera) && espera > 0 ? { reintentarEnS: espera } : {}),
    };
  }
  const leer = parserSse(alEvento);
  const lector = res.body.pipeThrough(new TextDecoderStream()).getReader();
  try {
    for (;;) {
      const { value, done } = await lector.read();
      if (done) break;
      leer(value);
    }
    leer("\n\n");
  } catch {
    return { ok: false, fallo: "sin_red" };
  }
  return { ok: true };
}

export type FalloConfirmacion =
  "vencida" | "no_autenticado" | "prohibido" | "demasiadas_solicitudes" | "sin_red" | "servidor";

/** POST /api/agent/confirm: el único punto donde una propuesta del agente se vuelve reporte. */
export async function decidirPropuesta(
  p: { sesionId: string; token: string; decision: "confirmar" | "cancelar"; jwt: string | null },
  fetcher: typeof fetch = fetch,
): Promise<{ ok: true } | { ok: false; fallo: FalloConfirmacion }> {
  if (!p.jwt) return { ok: false, fallo: "no_autenticado" };
  let res: Response;
  try {
    res = await fetcher("/api/agent/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.jwt}` },
      body: JSON.stringify({ sesion_id: p.sesionId, token: p.token, decision: p.decision }),
    });
  } catch {
    return { ok: false, fallo: "sin_red" };
  }
  if (res.ok) return { ok: true };
  const porEstado: Record<number, FalloConfirmacion> = {
    401: "no_autenticado",
    403: "prohibido",
    410: "vencida",
    429: "demasiadas_solicitudes",
  };
  return { ok: false, fallo: porEstado[res.status] ?? "servidor" };
}

/** Id de la conversación: uno por pestaña (sessionStorage). No identifica a la persona. */
export function idSesionChat(
  almacen: Pick<Storage, "getItem" | "setItem"> | undefined = typeof sessionStorage === "undefined"
    ? undefined
    : sessionStorage,
  nuevo: () => string = () => crypto.randomUUID(),
): string {
  const CLAVE = "rutaaccesible:sesion-chat";
  const previo = almacen?.getItem(CLAVE);
  if (previo && z.uuid().safeParse(previo).success) return previo;
  const id = nuevo();
  almacen?.setItem(CLAVE, id);
  return id;
}

/** "Busqué estacionamientos cerca…": cómo se muestra cada tool en la conversación. */
export function textoTool(nombre: string, parametros: Record<string, unknown>): string {
  const tipo = typeof parametros["tipo"] === "string" ? parametros["tipo"] : "";
  const LUGARES: Record<string, string> = {
    parque: "parques",
    restaurante: "restaurantes",
    atractivo: "atractivos",
    entretencion: "lugares de entretención",
    bencinera: "bencineras",
  };
  switch (nombre) {
    case "buscar_estacionamientos":
      return "Busqué estacionamientos reservados cerca";
    case "buscar_lugares":
      return `Busqué ${LUGARES[tipo] ?? "lugares"} cerca`;
    case "consultar_trafico":
      return "Calculé el tiempo de viaje";
    case "consultar_guia":
      return "Consulté la guía de RutaAccesible";
    case "reportar_estado":
      return "Preparé un reporte para que lo confirmes";
    default:
      return "Usé una herramienta";
  }
}

export const NOMBRE_ESTADO: Record<string, string> = {
  libre: "libre",
  ocupado: "ocupado",
  mal_uso: "con mal uso",
  inexistente: "inexistente",
};
