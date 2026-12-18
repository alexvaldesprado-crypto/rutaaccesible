import { describe, expect, it } from "vitest";
import { VERSION_API, versionCompleta } from "./version.js";

describe("versionCompleta", () => {
  it("agrega el SHA corto si existe", () => {
    expect(versionCompleta("abcdef1234567")).toBe(`${VERSION_API}+abcdef1`);
  });
  it("sin SHA devuelve la versión base", () => {
    expect(versionCompleta("")).toBe(VERSION_API);
  });
});
