import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hayVersionNueva } from "@/lib/version";
import { AvisoVersion } from "./AvisoVersion";

afterEach(cleanup);

describe("hayVersionNueva", () => {
  it("solo con dos versiones conocidas y distintas", () => {
    expect(hayVersionNueva("abc1234", "def5678")).toBe(true);
    expect(hayVersionNueva("abc1234", "abc1234")).toBe(false);
    expect(hayVersionNueva("abc1234", null)).toBe(false);
    expect(hayVersionNueva("local", "def5678")).toBe(false);
    expect(hayVersionNueva("abc1234", "local")).toBe(false);
  });
});

describe("AvisoVersion", () => {
  it("avisa de una versión nueva y recarga al tocar Actualizar", async () => {
    const recargar = vi.fn();
    render(<AvisoVersion actual="abc1234" consultar={async () => "def5678"} recargar={recargar} />);
    const aviso = await screen.findByRole("status");
    expect(aviso.textContent).toContain("Hay una versión nueva");
    fireEvent.click(screen.getByRole("button", { name: "Actualizar" }));
    expect(recargar).toHaveBeenCalledOnce();
  });

  it("no muestra nada con la misma versión ni en local", async () => {
    const consultar = vi.fn(async () => "abc1234");
    const { rerender } = render(<AvisoVersion actual="abc1234" consultar={consultar} />);
    await waitFor(() => expect(consultar).toHaveBeenCalled());
    expect(screen.queryByRole("status")).toBeNull();
    const local = vi.fn(async () => "def5678");
    rerender(<AvisoVersion actual="local" consultar={local} />);
    expect(local).not.toHaveBeenCalled();
  });

  it("revisa de nuevo al volver a la app", async () => {
    const consultar = vi.fn(async () => "abc1234");
    render(<AvisoVersion actual="abc1234" consultar={consultar} />);
    await waitFor(() => expect(consultar).toHaveBeenCalledTimes(1));
    consultar.mockResolvedValueOnce("def5678");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(await screen.findByRole("status")).toBeTruthy();
  });
});
