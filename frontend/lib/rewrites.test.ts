// @vitest-environment node
import { describe, expect, it } from "vitest";
import { reescriturasApi } from "./rewrites";

describe("reescriturasApi", () => {
  it("reescribe /api/* al backend sin doble barra", () => {
    expect(reescriturasApi("https://api.ejemplo.test/")).toEqual([
      { source: "/api/:path*", destination: "https://api.ejemplo.test/api/:path*" },
    ]);
  });
  it("sin BACKEND_URL no reescribe", () => {
    expect(reescriturasApi(undefined)).toEqual([]);
    expect(reescriturasApi("  ")).toEqual([]);
  });
});
