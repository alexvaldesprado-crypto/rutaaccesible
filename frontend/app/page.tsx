import { EstadoServicio } from "@/componentes/EstadoServicio";

const PANTALLAS = [
  { nombre: "Mapa", detalle: "Plazas reservadas cerca de ti, con su estado estimado." },
  {
    nombre: "Detalle y reporte",
    detalle: "Cómo llegar y avisar si la plaza está libre u ocupada.",
  },
  { nombre: "Guía local", detalle: "Lugares accesibles, bencineras, tráfico y avisos." },
  { nombre: "Asistente", detalle: "Pregunta por voz o texto y recibe respuestas con fuentes." },
];

export default function Inicio() {
  return (
    <main id="contenido" className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-8">
      <header>
        <h1 className="text-3xl font-bold">RutaAccesible</h1>
        <p className="mt-2 text-lg text-texto-suave">
          Estacionamientos reservados para personas con discapacidad en Santiago Centro,
          Providencia, Las Condes y Ñuñoa.
        </p>
      </header>

      <section aria-labelledby="titulo-pronto" className="rounded-lg bg-superficie p-4">
        <h2 id="titulo-pronto" className="text-xl font-semibold">
          Muy pronto
        </h2>
        <ul className="mt-3 flex flex-col gap-3">
          {PANTALLAS.map((p) => (
            <li key={p.nombre}>
              <strong>{p.nombre}:</strong> {p.detalle}
            </li>
          ))}
        </ul>
      </section>

      <EstadoServicio />
    </main>
  );
}
