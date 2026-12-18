// @vitest-environment node
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import manifest from "./manifest";

const publico = fileURLToPath(new URL("../public", import.meta.url));

describe("manifest", () => {
  const m = manifest();
  it("cumple los mínimos de instalación", () => {
    expect(m.name).toBeTruthy();
    expect(m.start_url).toBe("/");
    expect(m.display).toBe("standalone");
    expect(m.lang).toBe("es-CL");
    const tamanos = m.icons?.map((i) => i.sizes);
    expect(tamanos).toContain("192x192");
    expect(tamanos).toContain("512x512");
    expect(m.icons?.some((i) => i.purpose === "maskable")).toBe(true);
  });
  it("todos los íconos existen en public/", () => {
    for (const i of m.icons ?? []) expect(existsSync(publico + i.src)).toBe(true);
  });
});
