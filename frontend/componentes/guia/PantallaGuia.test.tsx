import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LugarGuia } from "@/lib/guia";
import { PantallaGuia, type DependenciasGuia } from "./PantallaGuia";

const PARQUE: LugarGuia = {
  nombre: "Parque Balmaceda",
  comuna: "providencia",
  distancia_m: 240,
  lat: -33.4262,
  lng: -70.6165,
};
const COPEC: LugarGuia = { ...PARQUE, nombre: "Copec Providencia", distancia_m: 1_250 };

function deps(cambios: Partial<DependenciasGuia> = {}): DependenciasGuia {
  return {
    ubicar: vi.fn(async () => ({ ok: true as const, lat: -33.4231, lng: -70.6101 })),
    lugares: vi.fn(async () => ({ ok: true as const, datos: [PARQUE] })),
    bencineras: vi.fn(async () => ({
      ok: true as const,
      datos: { bencineras: [COPEC], enlace_precios: "https://bencinaenlinea.cl" },
    })),
    trafico: vi.fn(async () => ({
      ok: true as const,
      datos: {
        duracion_sin_trafico_min: 14,
        distancia_km: 5.2,
        fuente: "osrm" as const,
        resumen: "Unos 14 min en auto (5,2 km), tiempo estimado sin tráfico.",
        enlace_waze: "https://waze.com/ul?ll=-33.438,-70.651&navigate=yes",
      },
    })),
    ...cambios,
  };
}

afterEach(cleanup);

describe("PantallaGuia", () => {
  it("parte en Lugares con parques cerca de Providencia y cambia de tipo", async () => {
    const d = deps();
    render(<PantallaGuia deps={d} />);
    expect(screen.getByRole("tab", { name: "Lugares" }).getAttribute("aria-selected")).toEqual(
      "true",
    );
    expect(await screen.findByText("Parque Balmaceda")).toBeTruthy();
    expect(d.lugares).toHaveBeenCalledWith("parque", expect.objectContaining({ lat: -33.4175 }));
    fireEvent.click(screen.getByLabelText("Restaurantes y cafés"));
    await waitFor(() => expect(d.lugares).toHaveBeenCalledWith("restaurante", expect.anything()));
    fireEvent.click(screen.getByLabelText("Entretención"));
    await waitFor(() => expect(d.lugares).toHaveBeenCalledWith("entretencion", expect.anything()));
  });

  it("estado vacío y error con reintento", async () => {
    const lugares = vi
      .fn<DependenciasGuia["lugares"]>()
      .mockResolvedValueOnce({ ok: false, fallo: "sin_red" })
      .mockResolvedValueOnce({ ok: true, datos: [] });
    render(<PantallaGuia deps={deps({ lugares })} />);
    expect((await screen.findByRole("alert")).textContent).toContain("Sin conexión");
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText(/No encontramos parques a menos de 1,5 km/)).toBeTruthy();
  });

  it("las flechas del teclado mueven entre pestañas", () => {
    render(<PantallaGuia deps={deps()} />);
    fireEvent.keyDown(screen.getByRole("tab", { name: "Lugares" }), { key: "ArrowLeft" });
    const avisos = screen.getByRole("tab", { name: "Avisos" });
    expect(avisos.getAttribute("aria-selected")).toEqual("true");
    expect(document.activeElement).toBe(avisos);
  });

  it("Bencinas: lista por distancia y deriva los precios a Bencina en Línea", async () => {
    render(<PantallaGuia deps={deps()} />);
    fireEvent.click(screen.getByRole("tab", { name: "Bencinas" }));
    expect(await screen.findByText("Copec Providencia")).toBeTruthy();
    expect(screen.getByText("a 1,3 km", { exact: false })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Bencina en Línea/ }).getAttribute("href")).toEqual(
      "https://bencinaenlinea.cl",
    );
  });

  it("Tráfico: calcula al pedirlo y ofrece Waze; usa mi ubicación si la doy", async () => {
    const d = deps();
    render(<PantallaGuia deps={d} />);
    fireEvent.click(screen.getByRole("tab", { name: "Tráfico" }));
    expect(screen.getByText(/Elige un destino/)).toBeTruthy();
    expect(d.trafico).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Usar mi ubicación" }));
    expect(await screen.findByRole("option", { name: "Mi ubicación" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "nunoa" } });
    fireEvent.click(screen.getByRole("button", { name: "Calcular tiempo de viaje" }));
    expect(await screen.findByText("14 min en auto, sin tráfico")).toBeTruthy();
    expect(d.trafico).toHaveBeenCalledWith(
      { lat: -33.4231, lng: -70.6101 },
      expect.objectContaining({ lugar: "Plaza Ñuñoa" }),
    );
    expect(screen.getByRole("link", { name: /Waze/ }).getAttribute("href")).toEqual(
      expect.stringContaining("waze.com"),
    );
  });

  it("Avisos: solo enlaces a fuentes oficiales, sin pedir datos", () => {
    const d = deps();
    render(<PantallaGuia deps={d} />);
    fireEvent.click(screen.getByRole("tab", { name: "Avisos" }));
    const enlaces = screen.getAllByRole("link");
    expect(enlaces.length).toBeGreaterThanOrEqual(5);
    for (const e of enlaces) expect(e.getAttribute("rel")).toEqual("noopener noreferrer");
    expect(screen.queryByLabelText("Buscar cerca de")).toBeNull();
  });

  it("si niegan la ubicación, lo explica y sigue con la comuna", async () => {
    render(
      <PantallaGuia deps={deps({ ubicar: async () => ({ ok: false, motivo: "denegada" }) })} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Usar mi ubicación" }));
    expect(await screen.findByText(/No tenemos permiso/)).toBeTruthy();
    expect((screen.getByLabelText("Buscar cerca de") as HTMLSelectElement).value).toBe(
      "providencia",
    );
  });
});
