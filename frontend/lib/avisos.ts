/**
 * Avisos de privacidad que se muestran una sola vez (Ley 19.628; principios de la Ley 21.719):
 * antes de pedir la ubicación y antes del primer dictado se explica qué dato se usa y para qué.
 * Se recuerda en el teléfono que la persona ya lo vio; no se envía a ningún servidor.
 */

export type ClaveAviso = "ubicacion" | "voz";

/** Recuerda si un aviso ya se aceptó. */
export interface Aviso {
  visto(): boolean;
  marcar(): void;
}

type Almacen = Pick<Storage, "getItem" | "setItem">;

const prefijo = "rutaaccesible:aviso-";

function almacenLocal(): Almacen | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    // Safari en modo privado o almacenamiento bloqueado.
    return undefined;
  }
}

/**
 * Aviso guardado en localStorage. Si no hay almacenamiento, se recuerda solo durante la visita:
 * el aviso puede volver a aparecer, pero nunca bloquea la app.
 */
export function avisoLocal(
  clave: ClaveAviso,
  almacen: Almacen | undefined = almacenLocal(),
): Aviso {
  let enMemoria = false;
  return {
    visto() {
      if (enMemoria) return true;
      try {
        return almacen?.getItem(prefijo + clave) === "1";
      } catch {
        return false;
      }
    },
    marcar() {
      enMemoria = true;
      try {
        almacen?.setItem(prefijo + clave, "1");
      } catch {
        // Sin almacenamiento: queda en memoria.
      }
    },
  };
}

/** Para dobles de prueba y pantallas sin aviso: se considera ya visto. */
export const avisoVisto: Aviso = { visto: () => true, marcar: () => undefined };

export const TEXTO_AVISO_UBICACION =
  "Tu ubicación exacta se queda en tu teléfono. Para buscar, al servidor llega aproximada (unos 100 m) y no la guardamos. Si prefieres, elige una comuna.";

export const TEXTO_AVISO_VOZ =
  "Para convertir tu voz en texto, tu navegador puede enviar el audio a su proveedor (por ejemplo, Google o Apple). RutaAccesible no graba ni guarda el audio. También puedes escribir.";

export const TEXTO_AVISO_CHAT =
  "Tus mensajes los procesa una IA externa (Anthropic) y se guardan 24 horas para mantener la conversación. No escribas datos personales ni de salud.";
