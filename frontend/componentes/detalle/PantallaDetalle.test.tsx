import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DetallePlaza, PedidoReporte } from "@/lib/detalle";
import { PantallaDetalle, type DependenciasDetalle } from "./PantallaDetalle";

const ID = "11111111-0000-0000-0000-000000000001";
const PLAZA: DetallePlaza = {
  id: ID,
  comuna: "providencia",
  direccion: "Av. Andrés Bello 2425",
  capacidad: 2,
  fuente: "propio",
  verificado: true,
  categoria: "reservado",
  cupos_totales: null,
  lat: -33.4176,
  lng: -70.6062,
  estado_estimado: "sin_datos",
  ultimo_reporte: null,
  actualizado_en: null,
  reportes_vigentes: {},
  ultimos_reportes: [],
};

function deps(o: Partial<DependenciasDetalle> = {}) {
  return {
    cargar: vi.fn<DependenciasDetalle["cargar"]>(async () => ({ ok: true, datos: PLAZA })),
    enviar: vi.fn<DependenciasDetalle["enviar"]>(async () => ({ ok: true })),
    token: vi.fn(async () => "jwt-anonimo"),
    nuevaClave: vi.fn(() => "clave-0001"),
    ...o,
  };
}

afterEach(cleanup);

describe("PantallaDetalle", () => {
  it("uso público: muestra lo que exige la norma como no verificado y permite reportar", async () => {
    const publico: DetallePlaza = {
      ...PLAZA,
      direccion: "Estacionamiento Mall",
      fuente: "osm",
      verificado: false,
      categoria: "publico",
      capacidad: 5,
      cupos_totales: 450,
    };
    render(
      <PantallaDetalle
        id={ID}
        deps={deps({ cargar: vi.fn(async () => ({ ok: true as const, datos: publico })) })}
      />,
    );
    expect(
      await screen.findByText(
        "Uso público: por norma debería tener al menos 5 cupos reservados (de 450 en total); no verificado.",
      ),
    ).toBeTruthy();
    expect(document.body.textContent).toContain("Ley 20.422");
    expect(document.body.textContent).not.toContain("· 5 cupos");
    expect(screen.getByRole("button", { name: /Libre/ })).toBeTruthy();
  });

  it("muestra el estacionamiento, el estado vacío y los deep links", async () => {
    render(<PantallaDetalle id={ID} deps={deps()} />);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Av. Andrés Bello 2425" }),
    ).toBeTruthy();
    expect(screen.getByText("Aún no hay reportes; sé el primero.")).toBeTruthy();
    expect(screen.getByText(/Verificada en terreno/)).toBeTruthy();
    expect(screen.getByText(/2 cupos/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ocupado" }));
    expect(document.body.textContent).not.toMatch(/\bplazas?\b/i);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    const gm = screen.getByRole("link", { name: "Ir con Google Maps" });
    expect(gm.getAttribute("href")).toContain("destination=-33.4176,-70.6062");
    expect(screen.getByRole("link", { name: "Ir con Waze" }).getAttribute("href")).toContain(
      "ll=-33.4176,-70.6062",
    );
  });

  it("con reportes muestra «último reporte hace N min»", async () => {
    const hace = new Date(Date.now() - 12 * 60_000).toISOString();
    const d = deps({
      cargar: vi.fn(async () => ({
        ok: true as const,
        datos: {
          ...PLAZA,
          estado_estimado: "ocupado" as const,
          ultimo_reporte: hace,
          reportes_vigentes: { ocupado: 2 },
        },
      })),
    });
    render(<PantallaDetalle id={ID} deps={d} />);
    expect(await screen.findByText("Último reporte hace 12 min.")).toBeTruthy();
    expect(screen.getByText(/Ocupado \(2\)/)).toBeTruthy();
  });

  it("reportar: diálogo de confirmación, sesión anónima y POST; luego recarga", async () => {
    const d = deps();
    render(<PantallaDetalle id={ID} deps={d} />);
    fireEvent.click(await screen.findByRole("button", { name: "Ocupado" }));
    const dialogo = screen.getByRole("dialog", { name: "Confirma tu reporte" });
    expect(dialogo.textContent).toContain("Av. Andrés Bello 2425");
    expect(dialogo.textContent).toContain("está ocupado");
    expect(d.enviar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar: Ocupado" }));
    expect(await screen.findByText(/tu reporte «Ocupado» quedó registrado/)).toBeTruthy();
    expect(d.enviar).toHaveBeenCalledWith<[PedidoReporte]>({
      estacionamientoId: ID,
      estado: "ocupado",
      idempotencyKey: "clave-0001",
      token: "jwt-anonimo",
    });
    await waitFor(() => expect(d.cargar).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("sin dirección, el diálogo nombra la comuna sin repetir «estacionamiento»", async () => {
    const d = deps({
      cargar: vi.fn(async () => ({ ok: true as const, datos: { ...PLAZA, direccion: null } })),
    });
    render(<PantallaDetalle id={ID} deps={d} />);
    fireEvent.click(await screen.findByRole("button", { name: "Libre" }));
    expect(screen.getByRole("dialog").textContent).toContain(
      "Vas a informar que este estacionamiento de Providencia (sin dirección registrada) está libre.",
    );
  });

  it("cancelar (o Escape) no envía nada", async () => {
    const d = deps();
    render(<PantallaDetalle id={ID} deps={d} />);
    fireEvent.click(await screen.findByRole("button", { name: "Libre" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    fireEvent.click(screen.getByRole("button", { name: "No existe" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(d.token).not.toHaveBeenCalled();
    expect(d.enviar).not.toHaveBeenCalled();
  });

  it("si falla, el reintento usa la misma clave de idempotencia", async () => {
    const enviar = vi
      .fn<DependenciasDetalle["enviar"]>()
      .mockResolvedValueOnce({ ok: false, fallo: "sin_red" })
      .mockResolvedValueOnce({ ok: true });
    const d = deps({ enviar });
    render(<PantallaDetalle id={ID} deps={d} />);
    fireEvent.click(await screen.findByRole("button", { name: "Libre" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar: Libre" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Tu reporte no se envió");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar: Libre" }));
    await screen.findByText(/quedó registrado/);
    expect(enviar.mock.calls.map(([p]) => p.idempotencyKey)).toEqual(["clave-0001", "clave-0001"]);
    expect(d.nuevaClave).toHaveBeenCalledTimes(1);
  });

  it("sin sesión no envía y avisa", async () => {
    const d = deps({ token: vi.fn(async () => null) });
    render(<PantallaDetalle id={ID} deps={d} />);
    fireEvent.click(await screen.findByRole("button", { name: "Libre" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar: Libre" }));
    expect((await screen.findByRole("alert")).textContent).toContain("No pudimos crear tu sesión");
    expect(d.enviar).not.toHaveBeenCalled();
  });

  it("error de carga con reintento; 404 sin reintento", async () => {
    const cargar = vi
      .fn<DependenciasDetalle["cargar"]>()
      .mockResolvedValueOnce({ ok: false, fallo: "servidor" })
      .mockResolvedValueOnce({ ok: true, datos: PLAZA });
    render(<PantallaDetalle id={ID} deps={deps({ cargar })} />);
    fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("heading", { level: 1 })).toBeTruthy();
    cleanup();
    render(
      <PantallaDetalle
        id={ID}
        deps={deps({
          cargar: vi.fn(async () => ({ ok: false as const, fallo: "no_encontrado" as const })),
        })}
      />,
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "No encontramos este estacionamiento",
    );
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
    expect(screen.getByRole("link", { name: "← Volver al mapa" }).getAttribute("href")).toBe("/");
  });

  it("muestra la estación de Metro más cercana si está a distancia caminable", async () => {
    render(
      <PantallaDetalle
        id={ID}
        deps={deps({
          metro: async () => ({
            ok: true,
            estaciones: [
              { nombre: "Tobalaba", lineas: ["L1", "L4"], lat: -33.41829, lng: -70.60165 },
              { nombre: "Baquedano", lineas: ["L1", "L5"], lat: -33.4372, lng: -70.6345 },
            ],
          }),
        })}
      />,
    );
    expect(await screen.findByText("Tobalaba")).toBeTruthy();
    expect(screen.getByText(/Metro más cercano/).textContent).toBe(
      "Metro más cercano: Tobalaba (Línea 1 y Línea 4), a 430 m.",
    );
  });
});
