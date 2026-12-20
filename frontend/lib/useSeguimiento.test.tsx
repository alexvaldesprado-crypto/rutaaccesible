import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Seguir } from "./ubicacion";
import { useSeguimiento } from "./useSeguimiento";

function Prueba({ seguir, activo }: { seguir: Seguir; activo: boolean }) {
  useSeguimiento(seguir, activo, () => undefined);
  return null;
}

function cambiarVisibilidad(estado: "hidden" | "visible") {
  Object.defineProperty(document, "visibilityState", { value: estado, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
}

afterEach(() => {
  cleanup();
  cambiarVisibilidad("visible");
});

describe("useSeguimiento", () => {
  it("no sigue si no está activo", () => {
    const seguir = vi.fn<Seguir>(() => () => undefined);
    render(<Prueba seguir={seguir} activo={false} />);
    expect(seguir).not.toHaveBeenCalled();
  });

  it("detiene el GPS al ocultarse la pantalla y lo retoma al volver", () => {
    const parar = vi.fn();
    const seguir = vi.fn<Seguir>(() => parar);
    const { unmount } = render(<Prueba seguir={seguir} activo />);
    expect(seguir).toHaveBeenCalledTimes(1);
    cambiarVisibilidad("hidden");
    expect(parar).toHaveBeenCalledTimes(1);
    cambiarVisibilidad("visible");
    expect(seguir).toHaveBeenCalledTimes(2);
    unmount();
    expect(parar).toHaveBeenCalledTimes(2);
  });
});
