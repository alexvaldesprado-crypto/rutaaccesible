import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EstadoServicio } from "./EstadoServicio";

afterEach(cleanup);

describe("EstadoServicio", () => {
  it("muestra cargando y luego disponible", async () => {
    let resolver: (v: "disponible") => void = () => undefined;
    const consultar = vi.fn(() => new Promise<"disponible">((r) => (resolver = r)));
    render(<EstadoServicio consultar={consultar} />);
    expect(screen.getByRole("status").textContent).toMatch(/Comprobando/);
    expect(
      screen.getByRole("region", { name: "Estado del servicio" }).getAttribute("aria-busy"),
    ).toBe("true");
    await act(async () => resolver("disponible"));
    expect(screen.getByRole("status").textContent).toMatch(/disponible/);
  });

  it("en error ofrece reintentar y vuelve a consultar", async () => {
    const consultar = vi
      .fn<() => Promise<"error" | "disponible">>()
      .mockResolvedValueOnce("error")
      .mockResolvedValueOnce("disponible");
    render(<EstadoServicio consultar={consultar} />);
    const boton = await screen.findByRole("button", { name: "Reintentar" });
    await act(async () => fireEvent.click(boton));
    expect(consultar).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("status").textContent).toMatch(/disponible/);
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
  });
});
