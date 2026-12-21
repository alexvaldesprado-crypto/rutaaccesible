import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacidad · RutaAccesible" };

const CONTACTO = "https://github.com/alexvaldesprado-crypto/rutaaccesible/issues";

/** Qué datos usa la app, para qué, quién los recibe y cuánto se guardan (Ley 19.628 y 21.719). */
const DATOS = [
  {
    dato: "Ubicación",
    para: "Mostrar los estacionamientos, lugares y estaciones de Metro cercanos.",
    como: "La exacta se queda en tu teléfono. Al servidor y al asistente llega aproximada (unos 100 m). No se guarda con tu sesión; solo queda aproximada en registros técnicos.",
    opcional: "Sí: puedes elegir una comuna.",
  },
  {
    dato: "Voz (dictado)",
    para: "Convertir lo que dices en texto para el asistente.",
    como: "La conversión la hace tu navegador, que puede enviar el audio a su proveedor (por ejemplo, Google o Apple). RutaAccesible no recibe ni guarda el audio, solo el texto que envías.",
    opcional: "Sí: puedes escribir.",
  },
  {
    dato: "Mensajes al asistente",
    para: "Responder tus preguntas y recordar la conversación.",
    como: "Los procesa Anthropic (modelos Claude) y se guardan 24 horas en Upstash. Las preguntas sobre normativa pueden pasar por Voyage AI para buscar en la guía.",
    opcional: "Sí: el mapa y la guía funcionan sin el asistente.",
  },
  {
    dato: "Reportes de estado",
    para: "Estimar si un estacionamiento está libre u ocupado.",
    como: "Se guardan en Supabase con un identificador de sesión anónima, sin tu nombre ni tu ubicación. Solo se crean si tú los confirmas.",
    opcional: "Sí.",
  },
  {
    dato: "Verificación anti-bots",
    para: "Evitar abusos antes de crear la sesión anónima.",
    como: "Cloudflare Turnstile revisa señales técnicas del navegador, sin pedirte resolver imágenes.",
    opcional: "No: es necesaria para reportar y usar el asistente.",
  },
];

export default function Privacidad() {
  return (
    <main id="contenido" className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-4">
      <header>
        <h1 className="text-2xl font-bold">Privacidad</h1>
        <p className="text-texto-suave">
          RutaAccesible no pide tu nombre, RUT, correo ni patente. Aquí explicamos qué datos usa y
          para qué.
        </p>
      </header>

      {DATOS.map((d) => (
        <section key={d.dato} className="rounded-lg bg-superficie p-4">
          <h2 className="text-lg font-semibold">{d.dato}</h2>
          <dl className="mt-2 flex flex-col gap-2">
            <div>
              <dt className="font-semibold">Para qué</dt>
              <dd>{d.para}</dd>
            </div>
            <div>
              <dt className="font-semibold">Cómo se trata</dt>
              <dd>{d.como}</dd>
            </div>
            <div>
              <dt className="font-semibold">¿Es opcional?</dt>
              <dd>{d.opcional}</dd>
            </div>
          </dl>
        </section>
      ))}

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">En tu teléfono</h2>
        <p>
          La app guarda en tu teléfono los últimos resultados (para usarla sin conexión) y si ya
          viste los avisos de ubicación y voz. Puedes borrarlos desde los ajustes del navegador
          («Borrar datos del sitio»).
        </p>
        <p>
          Los permisos de ubicación y micrófono los controlas tú: puedes quitarlos cuando quieras
          desde los ajustes del navegador o del teléfono.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Recomendación</h2>
        <p>
          No escribas ni dictes datos personales o de salud en el asistente: no los necesita para
          responder.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Tus derechos y contacto</h2>
        <p>
          Puedes pedir información sobre tus datos o su eliminación (Ley 19.628). Como la app no te
          identifica, indícanos la fecha aproximada de uso. Escríbenos en{" "}
          <a
            href={CONTACTO}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primario underline"
          >
            el repositorio del proyecto
            <span className="sr-only"> (se abre en una pestaña nueva)</span>
          </a>
          .
        </p>
        <p className="text-sm text-texto-suave">
          RutaAccesible es un proyecto educativo. Última actualización: 21 de diciembre de 2026.
        </p>
      </section>

      <Link
        href="/"
        className="inline-flex min-h-toque items-center self-start rounded-md border border-primario px-4 font-semibold text-primario"
      >
        Volver al mapa
      </Link>
    </main>
  );
}
