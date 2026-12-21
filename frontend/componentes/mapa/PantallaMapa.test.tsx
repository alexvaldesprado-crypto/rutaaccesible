import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Guardado } from "@/lib/cache";
import type { Consulta, PlazaCercana, ResultadoBusqueda } from "@/lib/plazas";
import type { Posicion, Ubicacion } from "@/lib/ubicacion";
import { PantallaMapa, type DependenciasMapa } from "./PantallaMapa";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("./Mapa", () => ({
  Mapa: ({ plazas, cargando }: { plazas: unknown[]; cargando: boolean }) => (
    <div data-testid="mapa" data-plazas={plazas.length} aria-busy={cargando} />
  ),
}));

const PLAZA: PlazaCercana = {
  id: "11111111-0000-0000-0000-000000000001",
  comuna: "providencia",
  direccion: "Av. Andrés Bello 2425",
  capacidad: 2,
  fuente: "propio",
  verificado: true,
  categoria: "reservado",
  cupos_totales: null,
  lat: -33.4176,
  lng: -70.6062,
  distancia_m: 120,
  estado_estimado: "ocupado",
  ultimo_reporte: null,
};
const ok = (plazas: PlazaCercana[], radio = 500): ResultadoBusqueda => ({
  ok: true,
  datos: { estacionamientos: plazas, total: plazas.length, radio_m: radio },
});

function deps(p: {
  ubicacion?: Ubicacion;
  resultados?: ResultadoBusqueda[];
  guardado?: Guardado | null;
}) {
  const cola = [...(p.resultados ?? [ok([PLAZA])])];
  const d = {
    ubicar: vi.fn(async () => p.ubicacion ?? { ok: true as const, lat: -33.4175, lng: -70.6065 }),
    buscar: vi.fn(async (_c: Consulta) => cola.shift() ?? ok([])),
    guardar: vi.fn(async () => undefined),
    leer: vi.fn(async () => p.guardado ?? null),
  } satisfies DependenciasMapa;
  return d;
}

afterEach(cleanup);

describe("PantallaMapa", () => {
  it("con GPS busca a 500 m, muestra la lista accesible y guarda el resultado", async () => {
    const d = deps({});
    render(<PantallaMapa deps={d} />);
    expect(await screen.findByText("1 estacionamiento a menos de 500 m.")).toBeTruthy();
    const enlace = screen.getByRole("link", { name: /Av\. Andrés Bello 2425/ });
    expect(enlace.getAttribute("href")).toBe(`/estacionamiento/${PLAZA.id}`);
    expect(enlace.textContent).toContain("Ocupado reportado");
    // Distancia exacta calculada en el teléfono (el servidor dio 120 m desde el punto redondeado).
    expect(enlace.textContent).toContain("a 30 m");
    expect(d.buscar).toHaveBeenCalledWith(expect.objectContaining({ radio: 500 }));
    expect(d.guardar).toHaveBeenCalledOnce();
  });

  it("vocabulario: dice «estacionamiento» y «cupos»; «plaza» solo en lugares públicos", async () => {
    render(<PantallaMapa deps={deps({})} />);
    await screen.findByText("1 estacionamiento a menos de 500 m.");
    const texto = document.body.textContent ?? "";
    expect(texto).toContain("2 cupos");
    // Las listas de comunas traen nombres propios («Plaza de Armas», «Metro Plaza Egaña»).
    const sinListas = document.body.cloneNode(true) as HTMLElement;
    sinListas.querySelectorAll("select").forEach((e) => e.remove());
    expect(sinListas.textContent).not.toMatch(/\bplazas?\b/i);
  });

  it("uso público: insignia propia y el filtro vuelve a buscar solo reservados", async () => {
    const publico: PlazaCercana = {
      ...PLAZA,
      id: "11111111-0000-0000-0000-000000000002",
      direccion: "Estacionamiento Mall",
      categoria: "publico",
      capacidad: 3,
      cupos_totales: 120,
      estado_estimado: "sin_datos",
    };
    const d = deps({ resultados: [ok([publico, PLAZA]), ok([PLAZA])] });
    render(<PantallaMapa deps={d} />);
    const enlace = await screen.findByRole("link", { name: /Estacionamiento Mall/ });
    expect(enlace.textContent).toContain("Uso público, sin verificar");
    expect(enlace.textContent).toContain("por norma debería tener al menos 3 cupos reservados");
    expect(d.buscar).toHaveBeenLastCalledWith(expect.objectContaining({ publicos: true }));
    fireEvent.click(
      screen.getByRole("checkbox", { name: /Incluir estacionamientos de uso público/ }),
    );
    await waitFor(() =>
      expect(d.buscar).toHaveBeenLastCalledWith(expect.objectContaining({ publicos: false })),
    );
  });

  it("en vivo: recalcula distancias al moverse y solo vuelve a buscar tras 200 m", async () => {
    let emitir: (p: Posicion) => void = () => undefined;
    const parar = vi.fn();
    const d = {
      ...deps({ resultados: [ok([PLAZA]), ok([PLAZA])] }),
      seguir: vi.fn((cb: (p: Posicion) => void) => ((emitir = cb), parar)),
    };
    const { unmount } = render(<PantallaMapa deps={d} />);
    await screen.findByText("1 estacionamiento a menos de 500 m.");
    await waitFor(() => expect(d.seguir).toHaveBeenCalledOnce());
    expect(d.buscar).toHaveBeenCalledTimes(1);

    // Se mueve ~170 m: la lista cambia la distancia, sin otra consulta al servidor.
    act(() => emitir({ lat: -33.416, lng: -70.6065, precision_m: 12 }));
    const enlace = screen.getByRole("link", { name: /Av\. Andrés Bello 2425/ });
    await waitFor(() => expect(enlace.textContent).toContain("a 180 m"));
    expect(d.buscar).toHaveBeenCalledTimes(1);

    // Se mueve ~330 m desde el punto de búsqueda: nueva consulta desde la nueva posición.
    act(() => emitir({ lat: -33.4145, lng: -70.6065, precision_m: 10 }));
    await waitFor(() => expect(d.buscar).toHaveBeenCalledTimes(2));
    expect(d.buscar).toHaveBeenLastCalledWith(
      expect.objectContaining({ lat: -33.4145, lng: -70.6065 }),
    );
    unmount();
    expect(parar).toHaveBeenCalled();
  });

  it("vacío: ofrece ampliar a 1 km y vuelve a buscar con ese radio", async () => {
    const d = deps({ resultados: [ok([]), ok([PLAZA], 1_000)] });
    render(<PantallaMapa deps={d} />);
    expect(
      await screen.findByText("No hay estacionamientos registrados en este radio."),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ampliar a 1 km" }));
    expect(await screen.findByText("1 estacionamiento a menos de 1 km.")).toBeTruthy();
    expect(d.buscar).toHaveBeenLastCalledWith(expect.objectContaining({ radio: 1_000 }));
  });

  it("los filtros de radio y comuna vuelven a buscar", async () => {
    const d = deps({});
    render(<PantallaMapa deps={d} />);
    await screen.findByText("1 estacionamiento a menos de 500 m.");
    fireEvent.click(screen.getByRole("radio", { name: "3 km" }));
    await waitFor(() =>
      expect(d.buscar).toHaveBeenLastCalledWith(expect.objectContaining({ radio: 3_000 })),
    );
    fireEvent.change(screen.getByRole("combobox", { name: "Comuna" }), {
      target: { value: "nunoa" },
    });
    await waitFor(() =>
      expect(d.buscar).toHaveBeenLastCalledWith(
        expect.objectContaining({ radio: 3_000, comuna: "nunoa" }),
      ),
    );
  });

  it("primera visita: explica el uso de la ubicación y la pide solo al tocar el botón", async () => {
    const d = deps({});
    const aviso = { visto: vi.fn(() => false), marcar: vi.fn() };
    render(<PantallaMapa deps={{ ...d, avisoUbicacion: aviso }} />);
    expect(await screen.findByText("Busquemos estacionamientos cerca de ti")).toBeTruthy();
    expect(screen.getByText(/exacta se queda en tu teléfono/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Más sobre privacidad" }).getAttribute("href")).toBe(
      "/privacidad",
    );
    expect(d.ubicar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Usar mi ubicación" }));
    await screen.findByText("1 estacionamiento a menos de 500 m.");
    expect(aviso.marcar).toHaveBeenCalledOnce();
    expect(d.ubicar).toHaveBeenCalledOnce();
  });

  it("primera visita: elegir una comuna funciona sin pedir la ubicación", async () => {
    const d = deps({});
    const aviso = { visto: () => false, marcar: vi.fn() };
    render(<PantallaMapa deps={{ ...d, avisoUbicacion: aviso }} />);
    fireEvent.change(await screen.findByRole("combobox", { name: /elige una comuna/i }), {
      target: { value: "providencia" },
    });
    await screen.findByText("1 estacionamiento a menos de 500 m.");
    expect(d.ubicar).not.toHaveBeenCalled();
    expect(aviso.marcar).not.toHaveBeenCalled();
  });

  it("sin GPS pide una comuna y busca desde su lugar conocido", async () => {
    const d = deps({ ubicacion: { ok: false, motivo: "denegada" } });
    render(<PantallaMapa deps={d} />);
    expect(await screen.findByText("No tenemos permiso para usar tu ubicación.")).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: /elige una comuna/i }), {
      target: { value: "providencia" },
    });
    await screen.findByText("1 estacionamiento a menos de 500 m.");
    expect(d.buscar).toHaveBeenCalledWith(
      expect.objectContaining({ lat: -33.4175, lng: -70.6065 }),
    );
    expect(screen.queryByRole("option", { name: "Mi ubicación" })).toBeNull();
  });

  it("sin permiso explica cómo darlo y «Usar mi ubicación» vuelve a pedirla", async () => {
    const d = deps({ ubicacion: { ok: false, motivo: "denegada" } });
    render(<PantallaMapa deps={d} />);
    expect(await screen.findByText(/Permisos → Ubicación → Permitir/)).toBeTruthy();
    d.ubicar.mockResolvedValueOnce({ ok: true, lat: -33.4175, lng: -70.6065 });
    fireEvent.click(screen.getByRole("button", { name: "Usar mi ubicación" }));
    await screen.findByText("1 estacionamiento a menos de 500 m.");
    expect(d.ubicar).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("option", { name: "Mi ubicación" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Usar mi ubicación" })).toBeNull();
  });

  it("buscando desde una comuna, si la ubicación sigue fuera de alcance lo avisa sin borrar la lista", async () => {
    const d = deps({ ubicacion: { ok: false, motivo: "fuera_de_alcance" } });
    render(<PantallaMapa deps={d} />);
    expect(
      await screen.findByText("Estás fuera de las comunas que cubrimos por ahora."),
    ).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: /elige una comuna/i }), {
      target: { value: "providencia" },
    });
    await screen.findByText("1 estacionamiento a menos de 500 m.");
    fireEvent.click(screen.getByRole("button", { name: "Usar mi ubicación" }));
    const aviso = await screen.findByRole("alert");
    expect(aviso.textContent).toContain("fuera de las comunas");
    expect(screen.getByText("1 estacionamiento a menos de 500 m.")).toBeTruthy();
    expect(d.buscar).toHaveBeenCalledTimes(1);
  });

  it("sin red muestra el catálogo guardado con su fecha", async () => {
    const d = deps({
      resultados: [{ ok: false, fallo: "sin_red" }],
      guardado: {
        consulta: { lat: -33.418, lng: -70.607, radio: 500 },
        respuesta: { estacionamientos: [PLAZA], total: 1, radio_m: 500 },
        guardadoEn: "2026-12-19T15:30:00.000Z",
      },
    });
    render(<PantallaMapa deps={d} />);
    expect(await screen.findByText(/Mostrando catálogo guardado del 19 de diciembre/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Av\. Andrés Bello/ })).toBeTruthy();
  });

  it("error con reintento", async () => {
    const d = deps({ resultados: [{ ok: false, fallo: "servidor" }, ok([PLAZA])] });
    render(<PantallaMapa deps={d} />);
    expect((await screen.findByRole("alert")).textContent).toContain(
      "No pudimos cargar los estacionamientos",
    );
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("1 estacionamiento a menos de 500 m.")).toBeTruthy();
  });

  it("Metro: se activa con un botón, lista las 3 más cercanas y ofrece metro.cl", async () => {
    const d = {
      ...deps({}),
      metro: vi.fn(async () => ({
        ok: true as const,
        estaciones: [
          {
            nombre: "Tobalaba",
            lineas: ["L1" as const, "L4" as const],
            lat: -33.41829,
            lng: -70.60165,
          },
          {
            nombre: "Los Leones",
            lineas: ["L1" as const, "L6" as const],
            lat: -33.42202,
            lng: -70.60856,
          },
          { nombre: "Pedro de Valdivia", lineas: ["L1" as const], lat: -33.42548, lng: -70.6138 },
          {
            nombre: "Baquedano",
            lineas: ["L1" as const, "L5" as const],
            lat: -33.4372,
            lng: -70.6345,
          },
        ],
      })),
    };
    render(<PantallaMapa deps={d} />);
    await screen.findByText("Av. Andrés Bello 2425");
    expect(d.metro).not.toHaveBeenCalled(); // la capa parte apagada
    const boton = screen.getByRole("button", { name: "Mostrar Metro" });
    fireEvent.click(boton);
    const seccion = await screen.findByRole("region", { name: "Metro cerca" });
    await waitFor(() => expect(seccion.querySelectorAll("li")).toHaveLength(3));
    expect(seccion.querySelector("li")?.textContent).toContain("Tobalaba: Línea 1 y Línea 4");
    expect(seccion.textContent).not.toContain("Baquedano");
    expect(screen.getByRole("link", { name: /metro\.cl/ }).getAttribute("href")).toBe(
      "https://www.metro.cl",
    );
    expect(screen.getByRole("button", { name: "Ocultar Metro" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("Metro: si la red no carga, avisa y permite reintentar", async () => {
    const d = {
      ...deps({}),
      metro: vi.fn(async () => ({ ok: false as const, fallo: "servidor" as const })),
    };
    render(<PantallaMapa deps={d} />);
    await screen.findByText("Av. Andrés Bello 2425");
    fireEvent.click(screen.getByRole("button", { name: "Mostrar Metro" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "No pudimos cargar las estaciones",
    );
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(d.metro).toHaveBeenCalledTimes(2));
  });
});
