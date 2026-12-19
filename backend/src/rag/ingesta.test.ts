import { describe, expect, it, vi } from "vitest";
import type { LlamarRest } from "../datos/supabase.js";
import { fragmentar, parsearFicha } from "./fichas.js";
import {
  ingerir,
  repositorioRagSupabase,
  type DocumentoIndexado,
  type RepositorioRag,
} from "./ingesta.js";
import type { Embeber } from "./voyage.js";

const ficha = (slug: string, texto = "Contenido de la sección.") => ({
  archivo: `${slug}.md`,
  texto: `---
slug: ${slug}
titulo: "Título ${slug}"
fuente_url: https://ejemplo.test/${slug}
fecha_fuente: 2026-01-15
grupo: guia
revisado_el: 2026-12-19
---

# Título ${slug}

Resumen.

## ¿Pregunta?

${texto}
`,
});

function repoFalso(inicial: DocumentoIndexado[] = []) {
  const repo = {
    listar: vi.fn(async () => inicial),
    guardarDocumento: vi.fn(async (c: { slug: string }) => `id-${c.slug}`),
    reemplazarFragmentos: vi.fn(async () => undefined),
    borrarDocumento: vi.fn(async () => undefined),
  } satisfies RepositorioRag;
  return repo;
}

const embeber = vi.fn<Embeber>(async (textos) => ({
  vectores: textos.map(() => [0.1]),
  tokens: textos.length * 5,
}));

describe("ingerir", () => {
  it("indexa las fichas nuevas con embeddings de tipo document", async () => {
    embeber.mockClear();
    const repo = repoFalso();
    const r = await ingerir([ficha("a"), ficha("b")], { repo, embeber });
    expect(r).toMatchObject({ fichas: 2, fragmentos: 4, reindexadas: ["a", "b"], borradas: [] });
    expect(r.tokens_embeddings).toBe(20);
    expect(embeber).toHaveBeenCalledWith(expect.any(Array), "document");
    expect(repo.reemplazarFragmentos).toHaveBeenCalledWith(
      "id-a",
      expect.arrayContaining([
        expect.objectContaining({ seccion: "¿Pregunta?", embedding: [0.1] }),
      ]),
    );
  });

  it("es idempotente: no recalcula embeddings si el contenido no cambió, salvo con forzar", async () => {
    const actual = ficha("a");
    const previo = {
      id: "id-a",
      slug: "a",
      fragmentos: fragmentar(parsearFicha(actual.archivo, actual.texto)).reverse(),
    };
    embeber.mockClear();
    const repo = repoFalso([previo]);
    const r = await ingerir([actual], { repo, embeber });
    expect(r).toMatchObject({ reindexadas: [], sin_cambios: ["a"], tokens_embeddings: 0 });
    expect(embeber).not.toHaveBeenCalled();
    expect(repo.guardarDocumento).toHaveBeenCalledOnce(); // los metadatos sí se actualizan

    const forzada = await ingerir([actual], { repo: repoFalso([previo]), embeber, forzar: true });
    expect(forzada.reindexadas).toEqual(["a"]);
  });

  it("reindexa una ficha editada y borra las que ya no existen", async () => {
    const previoA = { id: "id-a", slug: "a", fragmentos: [{ seccion: "x", contenido: "viejo" }] };
    const previoZ = { id: "id-z", slug: "z", fragmentos: [] };
    const repo = repoFalso([previoA, previoZ]);
    const r = await ingerir([ficha("a", "Texto nuevo.")], { repo, embeber });
    expect(r.reindexadas).toEqual(["a"]);
    expect(r.borradas).toEqual(["z"]);
    expect(repo.borrarDocumento).toHaveBeenCalledWith("id-z");
  });

  it("valida todo antes de escribir: una ficha inválida no deja nada a medias", async () => {
    const repo = repoFalso();
    const mala = { ...ficha("b"), texto: ficha("b").texto + "[VERIFICAR]" };
    await expect(ingerir([ficha("a"), mala], { repo, embeber })).rejects.toThrow("b.md");
    await expect(ingerir([ficha("a"), ficha("a")], { repo, embeber })).rejects.toThrow("repetido");
    expect(repo.listar).not.toHaveBeenCalled();
    expect(repo.guardarDocumento).not.toHaveBeenCalled();
  });

  it("con soloValidar no usa la red", async () => {
    const repo = repoFalso();
    const r = await ingerir([ficha("a")], { repo, embeber, soloValidar: true });
    expect(r.fragmentos).toBe(2);
    expect(repo.listar).not.toHaveBeenCalled();
  });
});

describe("repositorioRagSupabase", () => {
  const ID_DOC = "11111111-1111-4111-8111-111111111111";
  const ID_NUEVO = "22222222-2222-4222-8222-222222222222";

  it("inserta los fragmentos nuevos antes de borrar los anteriores del documento", async () => {
    const llamadas: string[] = [];
    const rest: LlamarRest = vi.fn(async (metodo, ruta) => {
      llamadas.push(`${metodo} ${ruta}`);
      return metodo === "POST"
        ? { status: 201, cuerpo: [{ id: ID_NUEVO }] }
        : { status: 204, cuerpo: null };
    });
    await repositorioRagSupabase(rest).reemplazarFragmentos(ID_DOC, [
      { seccion: "s", contenido: "c", embedding: [0.5, 1] },
    ]);
    expect(llamadas).toEqual([
      "POST fragmentos_rag?select=id",
      `DELETE fragmentos_rag?documento_id=eq.${ID_DOC}&id=not.in.(${ID_NUEVO})`,
    ]);
    expect(vi.mocked(rest).mock.calls[0]?.[2]?.cuerpo).toEqual([
      { documento_id: ID_DOC, seccion: "s", contenido: "c", embedding: "[0.5,1]" },
    ]);
  });

  it("hace upsert del documento por slug y devuelve su id", async () => {
    const rest: LlamarRest = vi.fn(async () => ({
      status: 201,
      cuerpo: [{ id: ID_DOC, slug: "a" }],
    }));
    const id = await repositorioRagSupabase(rest).guardarDocumento({
      slug: "a",
      titulo: "T",
      fuente_url: "https://ejemplo.test",
      fecha_fuente: "2026-01-01",
      grupo: "guia",
      revisado_el: "2026-12-19",
    });
    expect(id).toBe(ID_DOC);
    expect(vi.mocked(rest).mock.calls[0]?.[1]).toBe(
      "documentos_rag?on_conflict=slug&select=id,slug",
    );
    expect(vi.mocked(rest).mock.calls[0]?.[2]?.prefer).toContain("merge-duplicates");
  });
});
