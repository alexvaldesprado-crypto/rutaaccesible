import { afterEach, describe, expect, it, vi } from "vitest";
import { VERSION_API, versionCompleta } from "./version.js";

describe("versionCompleta", () => {
  it("agrega el SHA corto si existe", () => {
    expect(versionCompleta("abcdef1234567")).toBe(`${VERSION_API}+abcdef1`);
  });
  it("sin SHA devuelve la versión base", () => {
    expect(versionCompleta("")).toBe(VERSION_API);
  });

  afterEach(() => vi.unstubAllEnvs());
  it("en la imagen Docker usa GIT_SHA si no hay SHA de Vercel", () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "");
    vi.stubEnv("GIT_SHA", "1234567890abc");
    expect(versionCompleta()).toBe(`${VERSION_API}+1234567`);
  });
});
