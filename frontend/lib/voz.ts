/**
 * Voz del navegador (spec.md §4.4): dictado con SpeechRecognition (es-CL) y lectura con
 * speechSynthesis. Sin soporte, el dictado se oculta y la lectura sigue si existe.
 */

interface ResultadoDictado {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}
interface Reconocedor {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: ResultadoDictado) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type ConstructorReconocedor = new () => Reconocedor;

type VentanaConVoz = {
  SpeechRecognition?: ConstructorReconocedor;
  webkitSpeechRecognition?: ConstructorReconocedor;
};

export function constructorDictado(
  w: VentanaConVoz | undefined = typeof window === "undefined"
    ? undefined
    : (window as unknown as VentanaConVoz),
): ConstructorReconocedor | null {
  return w?.SpeechRecognition ?? w?.webkitSpeechRecognition ?? null;
}

export type FalloDictado = "permiso" | "sin_voz" | "otro";

/**
 * Tiempos del dictado. Con `continuous = false` el navegador corta en la primera pausa (~1–2 s),
 * y a una persona que habla pausado no le alcanzaba: aquí escucha en modo continuo y corta
 * nosotros tras un silencio más largo.
 */
export const TIEMPOS_DICTADO = {
  /** Silencio tras la última palabra que termina el dictado (el doble de la pausa del navegador). */
  silencioMs: 4_000,
  /** Espera para empezar a hablar. */
  inicioMs: 8_000,
  /** Tope de un dictado. */
  maximoMs: 30_000,
};

type Temporizador = ReturnType<typeof setTimeout>;
export interface Reloj {
  poner: (f: () => void, ms: number) => Temporizador;
  quitar: (t: Temporizador) => void;
}

/**
 * setTimeout y clearTimeout envueltos: llamados como método de otro objeto
 * (`reloj.poner(...)`), el navegador lanza "Illegal invocation" y el dictado nunca empieza.
 */
const RELOJ_NAVEGADOR: Reloj = {
  poner: (f, ms) => setTimeout(f, ms),
  quitar: (t) => clearTimeout(t),
};

/** Empieza a dictar; entrega el texto parcial y el final. Devuelve una función para detener. */
export function dictar(
  Constructor: ConstructorReconocedor,
  manejadores: {
    alTexto: (texto: string, final: boolean) => void;
    alFallo: (f: FalloDictado) => void;
    alTerminar: () => void;
  },
  tiempos = TIEMPOS_DICTADO,
  reloj: Reloj = RELOJ_NAVEGADOR,
): () => void {
  const r = new Constructor();
  r.lang = "es-CL";
  r.interimResults = true;
  r.continuous = true;
  let silencio = reloj.poner(() => r.stop(), tiempos.inicioMs);
  const tope = reloj.poner(() => r.stop(), tiempos.maximoMs);
  r.onresult = (e) => {
    reloj.quitar(silencio);
    silencio = reloj.poner(() => r.stop(), tiempos.silencioMs);
    let texto = "";
    let final = false;
    for (let i = 0; i < e.results.length; i++) {
      const res = e.results[i];
      if (!res) continue;
      texto += res[0]?.transcript ?? "";
      final = res.isFinal;
    }
    manejadores.alTexto(texto.trim(), final);
  };
  r.onerror = (e) =>
    manejadores.alFallo(
      e.error === "not-allowed" || e.error === "service-not-allowed"
        ? "permiso"
        : e.error === "no-speech"
          ? "sin_voz"
          : "otro",
    );
  r.onend = () => {
    reloj.quitar(silencio);
    reloj.quitar(tope);
    manejadores.alTerminar();
  };
  r.start();
  return () => r.stop();
}

export function hayLectura(
  s: SpeechSynthesis | undefined = typeof speechSynthesis === "undefined"
    ? undefined
    : speechSynthesis,
): boolean {
  return Boolean(s);
}

/** Lee un texto en voz alta en español de Chile; corta cualquier lectura anterior. */
export function leerEnVoz(
  texto: string,
  alTerminar: () => void,
  s: SpeechSynthesis | undefined = typeof speechSynthesis === "undefined"
    ? undefined
    : speechSynthesis,
): () => void {
  if (!s || typeof SpeechSynthesisUtterance === "undefined") {
    alTerminar();
    return () => undefined;
  }
  s.cancel();
  const u = new SpeechSynthesisUtterance(textoParaVoz(texto));
  u.lang = "es-CL";
  const voz =
    s.getVoices().find((v) => v.lang === "es-CL") ??
    s.getVoices().find((v) => v.lang.startsWith("es"));
  if (voz) u.voice = voz;
  u.onend = alTerminar;
  u.onerror = alTerminar;
  s.speak(u);
  return () => {
    s.cancel();
    alTerminar();
  };
}

/** Quita el marcado que suena mal en voz alta (asteriscos, almohadillas, enlaces). */
export function textoParaVoz(texto: string): string {
  return texto
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_#`>]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
